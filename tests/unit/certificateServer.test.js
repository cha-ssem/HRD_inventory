// 수료증 읽기 서버(apps-script/Certificate.gs): 보내는 내용, 하루 한도, 두 번 누름, 실패 처리 (Step 2-4)
import { describe, expect, it } from 'vitest'
import { loadAppsScript } from '../support/fakeGoogle.js'

const TOKEN = 'a'.repeat(32)
const KEY = 'test-key'
const READING = { isCertificate: true, title: '산업안전보건교육', date: '2026-11-20', hours: 8 }
const reply = (value, extra = {}) => ({ status: 200, body: { stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify(value) }], ...extra } })

const setup = ({ answer = () => reply(READING), properties = {}, tryLock } = {}) => {
  const calls = []
  const box = { answer }
  const fetch = (url, options) => {
    calls.push({ url, options, body: options.payload ? JSON.parse(options.payload) : null })
    return box.answer(calls.length)
  }
  const gs = loadAppsScript({ properties: { APP_TOKEN: TOKEN, ANTHROPIC_API_KEY: KEY, ...properties }, fetch, ...(tryLock ? { tryLock } : {}) })
  const read = (requestId = 'request-0001', image = 'QUJD') => gs.post({ action: 'readCertificate', token: TOKEN, requestId, image })
  return { gs, calls, read, box }
}

describe('AI에 보내는 내용', () => {
  it('사진과 읽을 항목만 보내고, 과정명·교육일·시간만 돌려준다', () => {
    const { calls, read } = setup({ answer: () => reply({ ...READING, name: '홍길동', birth: '1990-01-01' }) })
    expect(read()).toEqual({ ok: true, reading: { title: '산업안전보건교육', date: '2026-11-20', hours: 8 }, used: 1, limit: 30 })
    expect(calls[0].url).toBe('https://api.anthropic.com/v1/messages')
    expect(calls[0].options.headers['x-api-key']).toBe(KEY)
    const { body } = calls[0]
    expect(body.model).toBe('claude-opus-5-6')
    expect(body.messages[0].content[0]).toEqual({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'QUJD' } })
    expect(Object.keys(body.output_config.format.schema.properties)).toEqual(['isCertificate', 'title', 'date', 'hours'])
  })
  it('접속 키가 틀리면 AI를 부르지 않는다', () => {
    const { gs, calls } = setup()
    expect(gs.post({ action: 'readCertificate', token: 'b'.repeat(32), requestId: 'request-0001', image: 'QUJD' }).code).toBe('UNAUTHORIZED')
    expect(calls).toHaveLength(0)
  })
  it('사진 형식·크기나 요청 번호가 틀리면 AI를 부르지 않는다', () => {
    const { calls, read } = setup()
    expect(read('request-0001', '').code).toBe('BAD_IMAGE')
    expect(read('request-0001', '<script>').code).toBe('BAD_IMAGE')
    expect(read('request-0001', 'A'.repeat(6_000_004)).code).toBe('BAD_IMAGE')
    expect(read('x').code).toBe('BAD_REQUEST')
    expect(calls).toHaveLength(0)
  })
  it('API 키가 없으면 알리고 횟수를 쓰지 않는다', () => {
    const { calls, read, gs } = setup({ properties: { ANTHROPIC_API_KEY: '' } })
    expect(read().code).toBe('NO_API_KEY')
    expect(calls).toHaveLength(0)
    expect(gs.props.CERT_USAGE).toBeUndefined()
  })
})

describe('하루 한도와 두 번 누름', () => {
  it('하루 30장까지 읽고, 날짜가 바뀌면 다시 센다', () => {
    const { calls, read, gs } = setup({ properties: { CERT_USAGE: JSON.stringify({ day: '2026-12-25', count: 29, tries: 29 }) } })
    expect(read('request-0030')).toMatchObject({ ok: true, used: 30 })
    expect(read('request-0031')).toMatchObject({ ok: false, code: 'DAILY_LIMIT' })
    expect(calls).toHaveLength(1)
    gs.clock.day = '2026-12-26'
    expect(read('request-0032')).toMatchObject({ ok: true, used: 1 })
  })
  it('같은 요청을 다시 보내면 AI를 다시 부르지 않고 같은 결과를 준다', () => {
    const { calls, read } = setup()
    const first = read()
    expect(read()).toEqual(first)
    expect(calls).toHaveLength(1)
  })
  it('같은 요청을 아직 읽는 중이면 기다리라고 한다', () => {
    const { calls, read, gs, box } = setup()
    const seen = {}
    box.answer = () => {
      seen.second = gs.post({ action: 'readCertificate', token: TOKEN, requestId: 'request-0001', image: 'QUJD' })
      return reply(READING)
    }
    expect(read().ok).toBe(true)
    expect(seen.second.code).toBe('IN_PROGRESS')
    expect(calls).toHaveLength(1)
  })
  it('잠금을 얻지 못하면 AI를 부르지 않는다', () => {
    const { calls, read } = setup({ tryLock: () => false })
    expect(read().code).toBe('BUSY')
    expect(calls).toHaveLength(0)
  })
})

describe('실패하면 횟수를 되돌린다', () => {
  const failures = [
    ['연결 실패', () => { throw new Error('timeout') }, 'AI_NETWORK'],
    ['API 키 오류', () => ({ status: 401, body: {} }), 'AI_KEY'],
    ['잔액 부족', () => ({ status: 402, body: {} }), 'AI_BILLING'],
    ['붐빔', () => ({ status: 529, body: {} }), 'AI_BUSY'],
    ['잘못된 요청', () => ({ status: 400, body: { error: { message: 'x' } } }), 'AI_ERROR'],
    ['거절', () => ({ status: 200, body: { stop_reason: 'refusal', content: [] } }), 'AI_UNREADABLE'],
    ['중간에 끊김', () => reply(READING, { stop_reason: 'max_tokens' }), 'AI_UNREADABLE'],
    ['형식 오류', () => reply(READING, { stop_reason: 'schema_enforcement_failed' }), 'AI_UNREADABLE'],
    ['깨진 응답', () => ({ status: 200, body: '<html>' }), 'AI_UNREADABLE'],
    ['수료증이 아님', () => reply({ isCertificate: false, title: null, date: null, hours: null }), 'NOT_CERTIFICATE'],
  ]
  it.each(failures)('%s', (_, answer, code) => {
    const { read, gs, box } = setup({ answer })
    expect(read()).toMatchObject({ ok: false, code })
    expect(JSON.parse(gs.props.CERT_USAGE).count).toBe(0)
    box.answer = () => reply(READING)
    expect(read()).toMatchObject({ ok: true, used: 1 })
  })
  it('실패가 되풀이되면 하루 60번에서 멈춘다 (요금 보호)', () => {
    const { read, calls } = setup({ properties: { CERT_USAGE: JSON.stringify({ day: '2026-12-25', count: 0, tries: 60 }) } })
    expect(read().code).toBe('DAILY_LIMIT')
    expect(calls).toHaveLength(0)
  })
  it('오류 안내와 기록에 API 키와 사진이 나오지 않는다', () => {
    const { read, gs } = setup({ answer: () => { throw new Error(`bad ${KEY} QUJD`) } })
    expect(JSON.stringify(read())).not.toContain(KEY)
    expect(gs.logs.join('\n')).not.toMatch(/test-key|QUJD/)
  })
})

describe('설치 확인 (checkAiSetup)', () => {
  it('요금이 들지 않는 모델 조회로 키와 권한을 확인한다', () => {
    const { gs, calls } = setup({ answer: () => ({ status: 200, body: { id: 'claude-opus-5-6' } }) })
    gs.context.checkAiSetup()
    expect(calls[0].url).toBe('https://api.anthropic.com/v1/models/claude-opus-5-6')
    expect(gs.logs.at(-1)).toMatch(/준비되었습니다/)
    expect(gs.logs.join('\n')).not.toContain(KEY)
  })
  it('키가 없거나 틀리면 알려 준다', () => {
    const none = setup({ properties: { ANTHROPIC_API_KEY: '' } })
    none.gs.context.checkAiSetup()
    expect(none.gs.logs.at(-1)).toMatch(/ANTHROPIC_API_KEY/)
    const bad = setup({ answer: () => ({ status: 401, body: {} }) })
    bad.gs.context.checkAiSetup()
    expect(bad.gs.logs.at(-1)).toMatch(/API 키/)
  })
})
