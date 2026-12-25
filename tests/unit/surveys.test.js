// 교육 만족도조사 규칙 (src/domain/surveys.js)
import { describe, expect, it } from 'vitest'
import { fillNewLists } from '../../src/domain/defaults.js'
import { stateProblem } from '../../src/domain/stateSchema.js'
import {
  addQuestion, addSurvey, averageOf, cancelSurvey, DEFAULT_QUESTIONS, defaultQuestions, editQuestion, isFormUrl, resetDefaultQuestions, resultView, saveDefaultQuestions, setSurveyClosed, surveyCourses, surveyDraft, surveyList, surveyStatus,
} from '../../src/domain/surveys.js'
import { applyRecord, toTables } from '../../src/sync/records.js'
import { baseState, makeCtx } from './helpers.js'

const TODAY = '2026-12-25'
const course = (id, extra = {}) => ({ id, title: `과정${id}`, hours: 2, targetDeptIds: [], active: true, startDate: '', endDate: '', ...extra })
const state = { ...baseState(), courses: [course('c1'), course('c2', { startDate: '2026-12-01', endDate: '2026-12-03' }), course('c3', { startDate: '2026-12-10', endDate: '2026-12-11' }), course('c4', { active: false })] }
const FORM = { formId: 'form-000000001', url: 'https://docs.google.com/forms/d/e/abc/viewform', editUrl: 'https://docs.google.com/forms/d/abc/edit' }
const draft = (extra = {}) => surveyDraft(state, { courseId: 'c2', dueDate: '2026-12-31', questions: DEFAULT_QUESTIONS, ...extra }, TODAY)
const added = () => addSurvey(state, 'request-1', draft().value, FORM, makeCtx())

describe('설문 만들기', () => {
  it('최근에 끝난 과정부터 고르고, 사용 중지한 과정은 뺀다', () => {
    expect(surveyCourses(state).map((c) => c.id)).toEqual(['c3', 'c2', 'c1'])
  })
  it('제목, 마감일 안내, 문항을 만들고 이름을 받지 않는다고 알린다', () => {
    const { value } = draft()
    expect(value.title).toBe('「과정c2」 교육 만족도조사')
    expect(value.description).toMatch(/2026-12-31까지.*이름과 이메일은 받지 않습니다/)
    expect(value.questions).toHaveLength(6)
    expect(value.questions[0]).toEqual({ type: 'scale', text: '교육 내용이 만족스러웠다' })
  })
  it('과정, 마감일, 문항이 없으면 만들지 않는다', () => {
    expect(draft({ courseId: '' }).error).toMatch(/교육과정/)
    expect(draft({ dueDate: '2026-12-24' }).error).toMatch(/마감일/)
    expect(draft({ dueDate: '' }).error).toMatch(/마감일/)
    expect(draft({ questions: [] }).error).toMatch(/문항/)
  })
  it('문항을 더하되 빈칸, 같은 문항, 너무 많은 문항은 막는다', () => {
    const more = addQuestion(DEFAULT_QUESTIONS, { type: 'text', text: ' 다음에 듣고 싶은 교육 ' }, 'q1')
    expect(more.value.at(-1)).toEqual({ id: 'q1', type: 'text', text: '다음에 듣고 싶은 교육' })
    expect(addQuestion([], { type: 'text', text: ' ' }, 'q').ok).toBe(false)
    expect(addQuestion([], { type: 'text', text: '가'.repeat(61) }, 'q').ok).toBe(false)
    expect(addQuestion([], { type: 'date', text: '언제' }, 'q').ok).toBe(false)
    expect(addQuestion(more.value, { type: 'text', text: '다음에 듣고 싶은 교육' }, 'q').error).toMatch(/같은/)
    expect(addQuestion(Array.from({ length: 12 }, (_, i) => ({ text: String(i) })), { type: 'text', text: '더' }, 'q').error).toMatch(/12개/)
  })
})

describe('문항 고치기와 기본 문항', () => {
  it('문구와 종류를 고치고, 원래 목록은 바꾸지 않는다', () => {
    const { value } = editQuestion(DEFAULT_QUESTIONS, 'teacher', { type: 'text', text: ' 강사에게 바라는 점 ' })
    expect(value[1]).toEqual({ id: 'teacher', type: 'text', text: '강사에게 바라는 점' })
    expect(DEFAULT_QUESTIONS[1].type).toBe('scale')
    expect(editQuestion(DEFAULT_QUESTIONS, 'teacher', DEFAULT_QUESTIONS[1]).ok).toBe(true)
  })
  it('빈칸, 60자 넘는 문항, 다른 문항과 같은 문구, 없는 문항은 막는다', () => {
    const edit = (text, id = 'teacher') => editQuestion(DEFAULT_QUESTIONS, id, { type: 'scale', text })
    expect(edit(' ').error).toMatch(/입력/)
    expect(edit('가'.repeat(61)).error).toMatch(/60자/)
    expect(edit(DEFAULT_QUESTIONS[0].text).error).toMatch(/같은/)
    expect(edit('새 문구', '없음').ok).toBe(false)
  })
  it('기본 문항으로 저장하면 다음부터 나오고, 처음 문항으로 되돌릴 수 있다', () => {
    expect(defaultQuestions(state)).toEqual(DEFAULT_QUESTIONS)
    const mine = editQuestion(DEFAULT_QUESTIONS.slice(0, 2), 'content', { type: 'scale', text: '우리 문항' }).value
    const saved = saveDefaultQuestions(state, mine, makeCtx()).state
    expect(defaultQuestions(saved).map((q) => q.text)).toEqual(['우리 문항', DEFAULT_QUESTIONS[1].text])
    expect(stateProblem(saved)).toBe('')
    expect(saveDefaultQuestions(state, [], makeCtx()).ok).toBe(false)
    const reset = resetDefaultQuestions(saved, makeCtx()).state
    expect(defaultQuestions(reset)).toEqual(DEFAULT_QUESTIONS)
    expect(stateProblem(reset)).toBe('')
    expect(stateProblem({ ...saved, settings: { ...saved.settings, surveyQuestions: [{ id: 'a', type: 'file', text: '가' }] } })).toMatch(/문항/)
  })
  it('다른 PC에도 전해지고, 이 칸을 모르는 예전 화면이 보낸 설정으로는 지워지지 않는다', () => {
    const saved = saveDefaultQuestions(state, DEFAULT_QUESTIONS.slice(0, 1), makeCtx()).state
    const [record] = toTables(saved).settings
    expect(defaultQuestions(applyRecord(state, 'settings', record))).toHaveLength(1)
    const { surveyQuestions, ...old } = record
    expect(surveyQuestions).toHaveLength(1)
    expect(defaultQuestions(applyRecord(saved, 'settings', old))).toHaveLength(1)
    expect(defaultQuestions(applyRecord(saved, 'settings', toTables(resetDefaultQuestions(saved, makeCtx()).state).settings[0]))).toEqual(DEFAULT_QUESTIONS)
  })
})

describe('설문 기록', () => {
  it('폼 주소와 함께 남고, 같은 요청을 두 번 받아도 하나만 남는다', () => {
    const { state: next, value } = added()
    expect(value).toMatchObject({ id: 'request-1', courseId: 'c2', formId: FORM.formId, closed: false, cancelled: false })
    expect(addSurvey(next, 'request-1', draft().value, FORM, makeCtx()).state.surveys).toHaveLength(1)
    expect(stateProblem(next)).toBe('')
  })
  it('구글 폼이 아닌 주소는 받지 않는다', () => {
    expect(isFormUrl(FORM.url)).toBe(true)
    for (const url of ['javascript:alert(1)', 'https://docs.google.com.evil.com/forms/', 'http://docs.google.com/forms/d/1', '', undefined]) expect(isFormUrl(url)).toBe(false)
    expect(addSurvey(state, 'r', draft().value, { ...FORM, url: 'https://evil.example' }, makeCtx()).ok).toBe(false)
    const bad = added().state
    expect(stateProblem({ ...bad, surveys: [{ ...bad.surveys[0], url: 'javascript:alert(1)' }] })).toMatch(/설문/)
  })
  it('마감하고 다시 열고, 취소하면 지우지 않고 목록 뒤로 보낸다', () => {
    const { state: next } = added()
    const survey = (s) => s.surveys[0]
    expect(surveyStatus(survey(next), TODAY)).toBe('응답 받는 중')
    expect(surveyStatus(survey(next), '2027-01-01')).toBe('마감일 지남')
    const closed = setSurveyClosed(next, 'request-1', true, makeCtx()).state
    expect(surveyStatus(survey(closed), TODAY)).toBe('마감')
    expect(surveyStatus(survey(setSurveyClosed(closed, 'request-1', false, makeCtx()).state), TODAY)).toBe('응답 받는 중')
    const cancelled = cancelSurvey(next, 'request-1', makeCtx()).state
    expect(surveyStatus(survey(cancelled), TODAY)).toBe('취소')
    expect(cancelSurvey(cancelled, 'request-1', makeCtx()).ok).toBe(false)
    const two = { ...cancelled, surveys: [...cancelled.surveys, { ...survey(next), id: 'old', createdAt: '2020' }] }
    expect(surveyList(two).map((s) => s.id)).toEqual(['old', 'request-1'])
  })
  it('설문이 없던 예전 데이터도 그대로 쓴다', () => {
    const { surveys, ...old } = baseState()
    expect(surveys).toEqual([])
    expect(stateProblem(old)).toBe('')
    expect(fillNewLists(old).surveys).toEqual([])
  })
})

describe('결과', () => {
  it('점수별 인원으로 평균을 낸다', () => {
    expect(averageOf({ low: 1, counts: [0, 0, 1, 2, 2] })).toBe(4.2)
    expect(averageOf({ low: 1, counts: [0, 0, 0, 0, 0] })).toBeNull()
  })
  it('응답이 5명보다 적으면 숨기고, 넘으면 점수와 의견을 나눈다', () => {
    expect(resultView({ count: 4, minimum: 5 })).toEqual({ hidden: true, scales: [], texts: [] })
    const view = resultView({ count: 5, minimum: 5, questions: [{ type: 'scale', text: '가', low: 1, counts: [0, 0, 0, 0, 5] }, { type: 'text', text: '나', answers: ['좋다'], total: 1 }] })
    expect(view.hidden).toBe(false)
    expect(view.scales[0].average).toBe(5)
    expect(view.texts).toHaveLength(1)
  })
})
