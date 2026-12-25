// 교육 만족도조사: 문항, 만든 설문 기록, 결과 계산. 응답은 구글 폼에 있고 여기에는 저장하지 않는다
import { isValidDate } from './dates.js'
import { findCourse } from './courses.js'
import { clean, fail, ok, replaceById } from './result.js'

export const SATISFACTION = '만족도조사'
export const QUESTION_TYPES = [['scale', '5점 척도'], ['text', '의견 적기']]
export const DEFAULT_QUESTIONS = [
  { id: 'content', type: 'scale', text: '교육 내용이 만족스러웠다' },
  { id: 'teacher', type: 'scale', text: '강사의 설명을 이해하기 쉬웠다' },
  { id: 'schedule', type: 'scale', text: '교육 시간과 일정이 알맞았다' },
  { id: 'useful', type: 'scale', text: '내 업무에 도움이 된다' },
  { id: 'good', type: 'text', text: '좋았던 점을 적어 주세요' },
  { id: 'improve', type: 'text', text: '개선할 점을 적어 주세요' },
]
export const MAX_QUESTIONS = 12
const MAX_QUESTION_TEXT = 60

export const addQuestion = (questions, { type, text }, id) => {
  const value = clean(text)
  if (!value) return fail('추가할 문항을 입력해 주세요.')
  if (value.length > MAX_QUESTION_TEXT) return fail(`문항은 ${MAX_QUESTION_TEXT}자 이내로 입력해 주세요.`)
  if (!QUESTION_TYPES.some(([key]) => key === type)) return fail('문항 종류를 골라 주세요.')
  if (questions.some((q) => q.text === value)) return fail('같은 문항이 있습니다.')
  if (questions.length >= MAX_QUESTIONS) return fail(`문항은 ${MAX_QUESTIONS}개까지 넣을 수 있습니다.`)
  return { ok: true, value: [...questions, { id, type, text: value }] }
}

// 최근에 끝난 과정부터. 기간이 없는 과정은 뒤에
export const surveyCourses = (state) => state.courses.filter((c) => c.active)
  .toSorted((a, b) => (b.endDate ?? '').localeCompare(a.endDate ?? '') || a.title.localeCompare(b.title, 'ko'))

const descriptionOf = (dueDate) =>
  `${dueDate}까지 답해 주세요. 이름과 이메일은 받지 않습니다. 의견 칸에 본인이나 다른 사람의 이름, 연락처 같은 개인정보는 적지 마세요.`

// 구글 폼으로 보낼 내용
export const surveyDraft = (state, { courseId, dueDate, questions }, today) => {
  const course = findCourse(state, courseId)
  if (!course) return fail('교육과정을 선택해 주세요.')
  if (!isValidDate(dueDate) || dueDate < today) return fail('마감일은 오늘이나 그 뒤로 입력해 주세요.')
  if (!questions.length) return fail('문항을 하나 이상 골라 주세요.')
  return {
    ok: true,
    value: { courseId, dueDate, title: `「${course.title}」 교육 만족도조사`, description: descriptionOf(dueDate), questions: questions.map(({ type, text }) => ({ type, text })) },
  }
}

// 화면에서 여는 주소이므로 구글 폼 주소만 받는다
export const isFormUrl = (url) => typeof url === 'string' && /^https:\/\/(docs\.google\.com\/forms\/|forms\.gle\/)[\w\-./?=&%]*$/.test(url)

// id: 폼을 만들 때 보낸 요청 번호. 응답을 두 번 받아도 기록은 하나만 남는다
export const addSurvey = (state, id, { courseId, dueDate, title, questions }, form, ctx) => {
  const known = state.surveys.find((s) => s.id === id)
  if (known) return ok(state, known)
  if (!form.formId || !isFormUrl(form.url) || !isFormUrl(form.editUrl)) return fail('구글 폼 주소를 받지 못했습니다. 다시 시도해 주세요.')
  const at = ctx.now()
  const created = {
    id, kind: SATISFACTION, courseId, title, dueDate, questions, formId: form.formId, url: form.url, editUrl: form.editUrl,
    closed: false, cancelled: false, createdAt: at, updatedAt: at,
  }
  return ok({ ...state, surveys: [...state.surveys, created] }, created)
}

const change = (state, id, patch, ctx) => {
  const current = state.surveys.find((s) => s.id === id)
  if (!current) return fail('설문을 찾을 수 없습니다.')
  if (current.cancelled) return fail('이미 취소한 설문입니다.')
  return ok({ ...state, surveys: replaceById(state.surveys, id, { ...patch, updatedAt: ctx.now() }) })
}

export const setSurveyClosed = (state, id, closed, ctx) => change(state, id, { closed }, ctx)
export const cancelSurvey = (state, id, ctx) => change(state, id, { closed: true, cancelled: true }, ctx)

export const surveyStatus = (survey, today) => {
  if (survey.cancelled) return '취소'
  if (survey.closed) return '마감'
  return survey.dueDate < today ? '마감일 지남' : '응답 받는 중'
}

export const surveyList = (state) => state.surveys.toSorted((a, b) => Number(a.cancelled) - Number(b.cancelled) || b.createdAt.localeCompare(a.createdAt))

// 점수별 인원 → 평균(소수 첫째 자리). 답이 없으면 null
export const averageOf = ({ low, counts }) => {
  const total = counts.reduce((sum, n) => sum + n, 0)
  return total ? Math.round((counts.reduce((sum, n, i) => sum + n * (low + i), 0) / total) * 10) / 10 : null
}

export const resultView = (result) => {
  const questions = result.questions ?? []
  return {
    hidden: result.count < result.minimum,
    scales: questions.filter((q) => q.type === 'scale').map((q) => ({ ...q, average: averageOf(q) })),
    texts: questions.filter((q) => q.type === 'text'),
  }
}
