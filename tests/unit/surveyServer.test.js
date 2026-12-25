// 구글 폼 설문 서버 (apps-script/Survey.gs)
import { describe, expect, it } from 'vitest'
import { loadAppsScript } from '../support/fakeGoogle.js'

const TOKEN = 'a'.repeat(32)
const SURVEY = { requestId: 'request-0001', title: '만족도조사', description: '안내', questions: [{ type: 'scale', text: '만족한다' }, { type: 'text', text: '의견' }] }
const setup = (options = {}) => {
  const gs = loadAppsScript({ properties: { APP_TOKEN: TOKEN }, ...options })
  const call = (action, body = {}) => gs.post({ ...body, action, token: TOKEN })
  const create = (extra = {}) => call('createSurvey', { ...SURVEY, ...extra })
  return { gs, call, create }
}

describe('폼 만들기', () => {
  it('이름과 이메일을 받지 않는 폼을 게시하고 주소를 돌려준다', () => {
    const { gs, create } = setup()
    const made = create()
    expect(made).toMatchObject({ ok: true, url: expect.stringContaining('docs.google.com/forms/'), editUrl: expect.stringContaining('/edit') })
    const form = gs.forms[made.formId]
    expect(form).toMatchObject({ title: '만족도조사', description: '안내', published: true, accepting: true, collectEmail: false })
    expect(form.items.map((i) => [i.type, i.title, i.required])).toEqual([['SCALE', '만족한다', true], ['PARAGRAPH_TEXT', '의견', false]])
  })
  it('같은 요청을 두 번 보내도 폼은 하나만 만든다', () => {
    const { gs, create } = setup()
    expect(create()).toEqual(create())
    expect(Object.keys(gs.forms)).toHaveLength(1)
    create({ requestId: 'request-0002' })
    expect(Object.keys(gs.forms)).toHaveLength(2)
  })
  it('접속 키나 형식이 틀리면 만들지 않는다', () => {
    const { gs, create } = setup()
    expect(gs.post({ ...SURVEY, action: 'createSurvey', token: 'x' }).code).toBe('UNAUTHORIZED')
    for (const bad of [{ requestId: 'x' }, { title: ' ' }, { description: '가'.repeat(501) }, { questions: [] }, { questions: [{ type: 'file', text: '가' }] }, { questions: [null] }, { questions: Array.from({ length: 21 }, () => SURVEY.questions[0]) }]) {
      expect(create(bad).code).toBe('BAD_REQUEST')
    }
    expect(Object.keys(gs.forms)).toHaveLength(0)
  })
  it('권한을 승인하지 않았으면 할 일을 알려 준다', () => {
    const { create } = setup({ formError: 'Specified permissions are not sufficient to call FormApp.create' })
    expect(create()).toMatchObject({ code: 'NO_PERMISSION', error: expect.stringContaining('checkSurveySetup') })
    expect(setup({ formError: '알 수 없는 문제' }).create().code).toBe('SERVER_ERROR')
  })
})

describe('결과와 마감', () => {
  const answered = (count) => {
    const kit = setup()
    const { formId } = kit.create()
    for (let i = 0; i < count; i += 1) kit.gs.forms[formId].respond([String((i % 5) + 1), i === 0 ? '' : `의견${count - i}`])
    return { ...kit, formId, result: kit.call('surveyResult', { formId }) }
  }
  it('응답이 5명보다 적으면 응답 수만 준다', () => {
    expect(answered(4).result).toEqual({ ok: true, count: 4, minimum: 5, open: true })
  })
  it('점수별 인원과, 순서를 섞은 의견을 준다', () => {
    const { result } = answered(6)
    expect(result.count).toBe(6)
    expect(result.questions[0]).toEqual({ type: 'scale', text: '만족한다', low: 1, counts: [2, 1, 1, 1, 1] })
    expect(result.questions[1]).toEqual({ type: 'text', text: '의견', answers: ['의견1', '의견2', '의견3', '의견4', '의견5'], total: 5 })
  })
  it('마감하고 다시 열 수 있다', () => {
    const { call, formId } = answered(0)
    expect(call('setSurveyOpen', { formId, open: false })).toEqual({ ok: true, open: false })
    expect(call('surveyResult', { formId }).open).toBe(false)
    expect(call('setSurveyOpen', { formId, open: true }).open).toBe(true)
    expect(call('setSurveyOpen', { formId, open: 'yes' }).code).toBe('BAD_REQUEST')
  })
  it('이 프로그램이 만들지 않은 폼은 읽지도 닫지도 않는다', () => {
    const { call } = setup()
    expect(call('surveyResult', { formId: 'someone-elses-form' }).code).toBe('NOT_FOUND')
    expect(call('setSurveyOpen', { formId: '../x', open: false }).code).toBe('BAD_REQUEST')
  })
  it('처음 설정 확인은 폼을 만들지 않는다', () => {
    const { gs } = setup()
    gs.context.checkSurveySetup()
    expect(gs.logs.at(-1)).toContain('준비가 되었습니다')
    expect(Object.keys(gs.forms)).toHaveLength(0)
  })
})
