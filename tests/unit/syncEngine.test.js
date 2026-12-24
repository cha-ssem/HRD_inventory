// 시트 연결 상태와 자동 맞추기 (src/sync/engine.js)
import { describe, expect, it } from 'vitest'
import { buildSampleState } from '../../src/data/sampleData.js'
import { createEmptyState } from '../../src/domain/defaults.js'
import { addDepartment } from '../../src/domain/organization.js'
import { SYNC_KEY, createSyncEngine } from '../../src/sync/engine.js'
import { createPc, createSheetServer, TOKEN } from '../support/twoPcs.js'

const URL = 'https://script.google.com/macros/s/TEST_DEPLOY/exec'
const memoryKv = () => {
  const data = new Map()
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k), data }
}
const fakeTimers = () => {
  const box = { timeouts: [], intervals: [], listeners: {} }
  return {
    box,
    setTimeout: (fn) => box.timeouts.push(fn),
    clearTimeout: () => { box.timeouts = [] },
    setInterval: (fn) => box.intervals.push(fn),
    addEventListener: (name, fn) => { box.listeners[name] = fn },
  }
}
const setup = (server = createSheetServer()) => {
  const pc = createPc('a')
  const kv = memoryKv()
  const timers = fakeTimers()
  const engine = createSyncEngine({ store: pc.store, kv, createClient: () => server.client, now: () => '2026-12-24T10:00:00.000Z', timers })
  return { server, pc, kv, timers, engine }
}

describe('연결', () => {
  it('주소·접속 키 형식이 틀리면 저장하지 않고 알린다', async () => {
    const { engine, kv } = setup()
    expect((await engine.connect({ url: 'https://evil.example.com/exec', token: TOKEN })).error).toMatch(/Apps Script 웹 앱 주소/)
    expect((await engine.connect({ url: URL, token: 'short' })).error).toMatch(/접속 키는 영문·숫자 16~64자/)
    expect(kv.getItem(SYNC_KEY)).toBeNull()
  })
  it('연결하면 바로 맞추고, 상태와 마지막 맞춘 시각을 보여 준다', async () => {
    const { engine, pc } = setup()
    pc.store.replace(buildSampleState('2026-12-24'))
    const seen = []
    engine.subscribe((s) => seen.push(s.state))
    expect(await engine.connect({ url: ` ${URL} `, token: TOKEN })).toMatchObject({ ok: true })
    expect(seen).toEqual(['syncing', 'ok'])
    expect(engine.getStatus()).toMatchObject({ connected: true, url: URL, state: 'ok', lastSyncAt: '2026-12-24T10:00:00.000Z', pending: 0 })
    expect(engine.getStatus().message).toMatch(/^시트와 맞췄습니다. 받음 0건 · 보냄 \d+건$/)
  })
  it('양쪽에 데이터가 있으면 고르기 상태가 되고, 고르면 맞춘다', async () => {
    const server = createSheetServer()
    const first = setup(server)
    first.pc.store.replace(buildSampleState('2026-12-24'))
    await first.engine.connect({ url: URL, token: TOKEN })
    const second = setup(server)
    second.pc.store.apply((s, ctx) => addDepartment(s, '다른 부서', ctx))
    await second.engine.connect({ url: URL, token: TOKEN })
    expect(second.engine.getStatus()).toMatchObject({ state: 'choice', choice: { total: expect.any(Number) } })
    expect(await second.engine.syncNow('adopt')).toMatchObject({ ok: true })
    expect(second.pc.store.getState().employees).toHaveLength(30)
  })
  it('연결을 끊어도 이 PC 데이터는 남는다', async () => {
    const { engine, pc, kv } = setup()
    pc.store.replace(buildSampleState('2026-12-24'))
    await engine.connect({ url: URL, token: TOKEN })
    engine.disconnect()
    expect(kv.getItem(SYNC_KEY)).toBeNull()
    expect(engine.getStatus()).toMatchObject({ connected: false, state: 'idle' })
    expect(pc.store.getState().employees).toHaveLength(30)
    expect(await engine.syncNow()).toMatchObject({ code: 'NOT_CONNECTED' })
  })
})

describe('자동 맞추기', () => {
  it('입력하면 잠시 뒤 맞추고, 1분마다·인터넷이 다시 연결될 때도 맞춘다', async () => {
    const { engine, pc, timers, server } = setup()
    engine.start()
    await engine.connect({ url: URL, token: TOKEN })
    pc.store.apply((s, ctx) => addDepartment(s, '새 부서', ctx))
    expect(engine.getStatus().pending).toBe(1)
    expect(timers.box.timeouts).toHaveLength(1)
    await timers.box.timeouts[0]()
    expect(engine.getStatus().pending).toBe(0)
    expect((await server.client.request('ping')).counts.departments).toBe(1)
    expect(timers.box.intervals).toHaveLength(1)
    expect(typeof timers.box.listeners.online).toBe('function')
    expect(await timers.box.intervals[0]()).toMatchObject({ ok: true })
  })
  it('인터넷이 끊기면 오류 상태와 보내지 못한 건수를 보여 준다', async () => {
    const { engine, pc, server } = setup()
    await engine.connect({ url: URL, token: TOKEN })
    pc.store.apply((s, ctx) => addDepartment(s, '새 부서', ctx))
    server.setOffline(true)
    await engine.syncNow()
    expect(engine.getStatus()).toMatchObject({ state: 'error', pending: 1 })
    expect(engine.getStatus().message).toMatch(/인터넷/)
  })
  it('맞추는 중에 다시 부르면 같은 작업을 기다린 뒤 한 번 더 맞춘다', async () => {
    const { engine } = setup()
    await engine.connect({ url: URL, token: TOKEN })
    const a = engine.syncNow()
    const b = engine.syncNow()
    expect(b).toBe(a)
    await a
  })
})

describe('연결한 뒤 전체 교체(초기화·샘플·백업 불러오기)', () => {
  it('초기화하면 다음에 맞출 때 시트 데이터를 다시 받는다 (시트를 비우지 않는다)', async () => {
    const { engine, pc, server } = setup()
    engine.start()
    pc.store.replace(buildSampleState('2026-12-24'))
    await engine.connect({ url: URL, token: TOKEN })
    await engine.syncNow()
    pc.store.replace(createEmptyState())
    expect(await engine.syncNow()).toMatchObject({ ok: true })
    expect(pc.store.getState().employees).toHaveLength(30)
    expect((await server.client.request('ping')).counts.employees).toBe(30)
  })
  it('다른 데이터로 바꾸면 어느 쪽을 쓸지 다시 고르게 한다', async () => {
    const { engine, pc } = setup()
    engine.start()
    pc.store.replace(buildSampleState('2026-12-24'))
    await engine.connect({ url: URL, token: TOKEN })
    pc.store.replace(buildSampleState('2026-12-24'))
    await engine.syncNow()
    expect(engine.getStatus().state).toBe('choice')
  })
})
