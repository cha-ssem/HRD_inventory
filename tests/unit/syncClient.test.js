// 시트 연결 요청 (src/sync/client.js)
import { describe, expect, it } from 'vitest'
import { createSyncClient } from '../../src/sync/client.js'

const URL = 'https://script.google.com/macros/s/X/exec'
const reply = (body, { ok = true, status = 200, badJson = false } = {}) => async (url, options) => ({
  ok, status, url, options, json: async () => (badJson ? Promise.reject(new Error('x')) : body),
})

describe('시트 연결 요청', () => {
  it('접속 키와 요청 이름을 본문에 넣어 단순 요청(text/plain)으로 보낸다', async () => {
    const calls = []
    const fetchImpl = async (url, options) => {
      calls.push({ url, options })
      return { ok: true, status: 200, json: async () => ({ ok: true }) }
    }
    expect(await createSyncClient({ url: URL, token: 'T', fetchImpl }).request('ping', { since: 3 })).toEqual({ ok: true })
    expect(calls[0].url).toBe(URL)
    expect(calls[0].options.headers['Content-Type']).toBe('text/plain;charset=utf-8')
    expect(JSON.parse(calls[0].options.body)).toEqual({ since: 3, action: 'ping', token: 'T' })
  })
  it('연결 실패·시간 초과·응답 오류·읽을 수 없는 응답을 알기 쉽게 알린다', async () => {
    const request = (fetchImpl) => createSyncClient({ url: URL, token: 'T', fetchImpl }).request('ping')
    expect((await request(async () => { throw new TypeError('fail') })).error).toBe('구글 시트에 연결할 수 없습니다. 인터넷 연결을 확인해 주세요.')
    const abort = Object.assign(new Error('a'), { name: 'AbortError' })
    expect((await request(async () => { throw abort })).error).toMatch(/응답이 늦어/)
    expect((await request(reply({}, { ok: false, status: 500 }))).error).toBe('시트 응답 오류(500)입니다. 배포 주소를 확인해 주세요.')
    expect((await request(reply({}, { badJson: true }))).code).toBe('BAD_RESPONSE')
  })
  it('시간 제한이 지나면 요청을 멈춘다', async () => {
    const fetchImpl = (url, options) => new Promise((resolve, reject) => {
      options.signal.addEventListener('abort', () => reject(Object.assign(new Error('a'), { name: 'AbortError' })))
    })
    const result = await createSyncClient({ url: URL, token: 'T', fetchImpl, timeoutMs: 5 }).request('ping')
    expect(result.code).toBe('NETWORK')
  })
})
