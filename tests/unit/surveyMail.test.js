// 설문 메일: 받을 사람 규칙과 서버 (apps-script/Mail.gs)
import { describe, expect, it, vi } from 'vitest'
import { stateProblem } from '../../src/domain/stateSchema.js'
import { mailTargets, mailText, recordMailSent } from '../../src/domain/surveyMail.js'
import { sendSurveyMails } from '../../src/sync/surveyMail.js'
import { loadAppsScript } from '../support/fakeGoogle.js'
import { baseState, employee, makeCtx } from './helpers.js'

const TOKEN = 'a'.repeat(32)
const person = (id, patch = {}) => employee({ id, empNo: id.toUpperCase(), name: `이름${id}`, companyEmail: `${id}@example.com`, ...patch })
const heard = (employeeId, date, patch = {}) => ({ id: `r-${employeeId}-${date}`, employeeId, courseId: 'c1', date, hours: 1, completed: true, cancelled: false, ...patch })
const survey = (patch = {}) => ({
  id: 'survey-1', kind: '만족도조사', courseId: 'c1', title: '「품질」 교육 만족도조사', dueDate: '2027-01-01', questions: [{ type: 'scale', text: '가' }], formId: 'form-0000000001',
  url: 'https://docs.google.com/forms/d/e/x/viewform', editUrl: 'https://docs.google.com/forms/d/x/edit', closed: false, cancelled: false, createdAt: 't', updatedAt: 't', ...patch,
})

describe('받을 사람', () => {
  const people = [person('a'), person('b', { status: '휴직', personalEmail: 'b@example.net' }), person('c', { status: '퇴사' }), person('d', { companyEmail: '' }), person('e'), person('f'), person('g')]
  const enrollments = [heard('a', '2026-12-10'), heard('b', '2026-12-10'), heard('c', '2026-12-10'), heard('d', '2026-12-10'), heard('e', '2025-12-10'), heard('f', '2026-12-10', { cancelled: true }), heard('g', '2026-12-10', { courseId: 'c2' })]
  const state = { ...baseState(), employees: people, enrollments, surveys: [survey()] }
  it('그 과정을 들은 재직·휴직자만 나오고, 최근에 들은 재직자 중 회사메일이 있는 사람만 체크한다', () => {
    expect(mailTargets(state, survey()).map((t) => [t.employee.id, t.picked])).toEqual([['a', true], ['b', false], ['d', false], ['e', false]])
    expect(mailTargets({ ...state, enrollments: [] }, survey())).toEqual([])
  })
  it('보낸 사람과 날짜를 남기고, 다음에는 체크하지 않는다', () => {
    const once = recordMailSent(state, 'survey-1', ['a', 'b'], '2026-12-25', makeCtx()).state
    const twice = recordMailSent(once, 'survey-1', ['a'], '2026-12-26', makeCtx()).state
    expect(twice.surveys[0].sentTo).toEqual([{ employeeId: 'b', on: '2026-12-25' }, { employeeId: 'a', on: '2026-12-26' }])
    expect(state.surveys[0].sentTo).toBeUndefined()
    expect(mailTargets(twice, twice.surveys[0])[0]).toMatchObject({ picked: false, sentOn: '2026-12-26' })
    expect(stateProblem({ ...twice, surveys: [{ ...twice.surveys[0], sentTo: 'x' }] })).toMatch(/메일 보낸 사람/)
  })
})

const setup = ({ people = [person('a'), person('b', { personalEmail: 'b@example.net' })], surveyPatch = {}, ...options } = {}) => {
  const gs = loadAppsScript({ properties: { APP_TOKEN: TOKEN, 'SURVEY_form-0000000001': '1' }, ...options })
  const call = (action, body = {}) => gs.post({ ...body, action, token: TOKEN })
  call('push', { records: { employees: people, surveys: [survey(surveyPatch)], settings: [{ id: 'settings', company: { name: '가상회사\r\nBcc: x@example.org' }, updatedAt: 't' }] } })
  const send = (recipients, extra = {}) => call('sendSurveyMail', { requestId: 'request-0001', surveyId: 'survey-1', recipients, ...extra })
  return { gs, call, send }
}
const to = (employeeId, kind = 'company') => ({ employeeId, to: kind })

describe('메일 서버', () => {
  it('시트의 주소로 한 사람씩 보내고, 글은 화면의 미리보기와 같다', () => {
    const { gs, send } = setup()
    expect(send([to('a'), to('b', 'personal')])).toEqual({ ok: true, sent: ['a', 'b'], failed: [], remaining: 98 })
    expect(gs.mails.map((m) => m.to)).toEqual(['a@example.com', 'b@example.net'])
    expect(gs.mails[0]).toEqual({ to: 'a@example.com', name: '가상회사 Bcc: x@example.org', ...mailText(survey(), '이름a') })
  })
  it('같은 요청을 다시 받으면 이미 보낸 사람에게 또 보내지 않는다. 새 요청이면 보낸다', () => {
    const { gs, send } = setup()
    send([to('a')])
    expect(send([to('a'), to('b')]).sent).toEqual(['a', 'b'])
    expect(gs.mails).toHaveLength(2)
    send([to('a')], { requestId: 'request-0002' })
    expect(gs.mails).toHaveLength(3)
  })
  it('프로그램이 보낸 주소와 글은 쓰지 않고, 시트에 없거나 퇴사했거나 주소가 없으면 보내지 않는다', () => {
    const { gs, send } = setup({ people: [person('a'), person('c', { status: '퇴사' }), person('d', { companyEmail: '' }), person('e', { companyEmail: 'x@example.com,y@example.com' })] })
    const result = send([{ ...to('a'), email: 'evil@example.org', body: '다른 글' }, to('c'), to('d'), to('e'), to('zz'), to('a', 'personal')])
    expect(result.sent).toEqual(['a'])
    expect(result.failed.map((f) => f.employeeId)).toEqual(['c', 'd', 'e', 'zz', 'a'])
    expect(gs.mails).toHaveLength(1)
    expect(JSON.stringify(gs.mails)).not.toMatch(/evil|다른 글/)
  })
  it('접속 키, 형식, 설문이 틀리면 보내지 않는다', () => {
    const { gs, call, send } = setup()
    expect(gs.post({ action: 'sendSurveyMail', token: 'x' }).code).toBe('UNAUTHORIZED')
    for (const bad of [[], [null], [{ employeeId: 'a', to: 'x' }], [to('')], Array.from({ length: 11 }, () => to('a'))]) expect(send(bad).code).toBe('BAD_REQUEST')
    expect(send([to('a')], { requestId: 'x' }).code).toBe('BAD_REQUEST')
    expect(send([to('a')], { surveyId: 'none' }).code).toBe('NOT_FOUND')
    for (const surveyPatch of [{ closed: true }, { cancelled: true }, { url: 'https://example.org/forms' }, { formId: 'other-form-01' }]) expect(setup({ surveyPatch }).send([to('a')]).code).toBe('NOT_FOUND')
    expect(gs.mails).toHaveLength(0)
    expect(call('mailQuota')).toEqual({ ok: true, remaining: 100 })
  })
  it('하루 한도가 모자라면 아무에게도 보내지 않고, 한 사람이 실패해도 나머지는 보낸다', () => {
    const short = setup({ mail: { quota: 1 } })
    expect(short.send([to('a'), to('b')])).toMatchObject({ code: 'MAIL_QUOTA', error: expect.stringContaining('1통') })
    expect(short.gs.mails).toHaveLength(0)
    const broken = setup({ mail: { error: (address) => (address.startsWith('a') ? 'Invalid email' : '') } })
    expect(broken.send([to('a'), to('b')])).toMatchObject({ sent: ['b'], failed: [{ employeeId: 'a' }] })
  })
  it('권한을 승인하지 않았으면 할 일을 알려 준다', () => {
    const { call, send } = setup({ mail: { denied: true } })
    for (const result of [call('mailQuota'), send([to('a')])]) expect(result).toMatchObject({ code: 'NO_PERMISSION', error: expect.stringContaining('checkMailSetup') })
  })
})

describe('10명씩 나눠 보내기', () => {
  const recipients = Array.from({ length: 23 }, (_, i) => to(`p${i}`))
  const fakeSync = (send, pending = 0) => ({ syncNow: vi.fn(async () => {}), getStatus: () => ({ connected: true, pending }), sendSurveyMail: vi.fn(send) })
  const good = async ({ recipients: list }) => ({ ok: true, sent: list.map((r) => r.employeeId), failed: [], remaining: 7 })
  it('묶음마다 보낸 사람을 알리고 합계를 돌려준다', async () => {
    const seen = []
    const sync = fakeSync(good)
    expect(await sendSurveyMails(sync, { surveyId: 's', requestId: 'r', recipients }, (ids) => seen.push(ids.length))).toEqual({ ok: true, sent: 23, failed: [], remaining: 7 })
    expect(seen).toEqual([10, 10, 3])
  })
  it('중간에 끊기면 멈추고, 앞에서 보낸 수를 돌려준다', async () => {
    let calls = 0
    const sync = fakeSync(async (mail) => { calls += 1; return calls === 2 ? { ok: false, error: '끊김' } : good(mail) })
    expect(await sendSurveyMails(sync, { surveyId: 's', requestId: 'r', recipients }, () => {})).toMatchObject({ ok: false, sent: 10, error: '끊김' })
    expect(calls).toBe(2)
  })
  it('시트에 보내지 못한 변경이 있으면 메일을 보내지 않는다', async () => {
    const sync = fakeSync(good, 2)
    expect((await sendSurveyMails(sync, { surveyId: 's', requestId: 'r', recipients }, () => {})).ok).toBe(false)
    expect(sync.sendSurveyMail).not.toHaveBeenCalled()
  })
})
