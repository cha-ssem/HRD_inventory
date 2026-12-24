// 시트 연결 상태와 자동 맞추기 (src/sync/engine.js)
import { describe, expect, it } from 'vitest'
import { buildSampleState } from '../../src/data/sampleData.js'
import { createEmptyState } from '../../src/domain/defaults.js'
import { addDepartment } from '../../src/domain/organization.js'
import { SYNC_KEY, SYNC_STATUS_KEY, createSyncEngine } from '../../src/sync/engine.js'
import { createPc, createSheetServer, TOKEN } from '../support/twoPcs.js'

const URL = 'https://script.google.com/macros/s/TEST_DEPLOY/exec'
const memoryKv = () => {
  const data = new Map()
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k), data }
}
const fakeTimers = () => {
  const active = new Map()
  const box = {
    seq: 0, intervals: [], listeners: {}, active,
    get timeouts() { return [...active.values()].map((t) => t.fn) },
    delays: () => [...active.values()].map((t) => t.ms),
  }
  return {
    box,
    setTimeout: (fn, ms) => {
      box.seq += 1
      const id = box.seq
      active.set(id, { fn: () => { active.delete(id); return fn() }, ms })
      return id
    },
    clearTimeout: (id) => { active.delete(id) },
    setInterval: (fn) => box.intervals.push(fn),
    addEventListener: (name, fn) => { box.listeners[name] = fn },
  }
}
const setup = (server = createSheetServer(), { kv = memoryKv(), online = { value: true } } = {}) => {
  const pc = createPc('a')
  const timers = fakeTimers()
  const clock = { ms: Date.parse('2026-12-24T10:00:00.000Z') }
  const engine = createSyncEngine({
    store: pc.store, kv, createClient: () => server.client, now: () => new Date(clock.ms).toISOString(), timers, isOnline: () => online.value,
  })
  return { server, pc, kv, timers, engine, clock, online }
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

describe('Step 2-2 다시 보내기와 연결 상태', () => {
  const failing = (server, code = 'NETWORK') => ({ request: async (action, payload) => (server.down ? { ok: false, code, error: '구글 시트에 연결할 수 없습니다. 인터넷 연결을 확인해 주세요.' } : server.client.request(action, payload)) })

  it('실패하면 30초 뒤, 또 실패하면 1분 뒤 다시 시도하고, 성공하면 처음으로 돌아간다', async () => {
    const server = createSheetServer()
    const proxy = failing(server)
    const t = setup({ client: proxy })
    await t.engine.connect({ url: URL, token: TOKEN })
    t.pc.store.apply((s, ctx) => addDepartment(s, '새 부서', ctx))
    server.down = true
    await t.engine.syncNow()
    expect(t.engine.getStatus()).toMatchObject({ state: 'error', failures: 1, nextRetryAt: '2026-12-24T10:00:30.000Z', pending: 1 })
    expect(t.timers.box.delays()).toContain(30_000)
    await t.timers.box.active.get(Math.max(...t.timers.box.active.keys())).fn()
    expect(t.engine.getStatus()).toMatchObject({ failures: 2, nextRetryAt: '2026-12-24T10:01:00.000Z' })
    server.down = false
    await t.timers.box.active.get(Math.max(...t.timers.box.active.keys())).fn()
    expect(t.engine.getStatus()).toMatchObject({ state: 'ok', failures: 0, nextRetryAt: null, pending: 0 })
    expect(t.timers.box.delays()).not.toContain(60_000)
  })

  it('접속 키 오류는 자동으로 되풀이하지 않는다. 1분마다 맞추기도 쉰다', async () => {
    const server = createSheetServer()
    const t = setup({ client: failing(server, 'UNAUTHORIZED') })
    t.engine.start()
    await t.engine.connect({ url: URL, token: TOKEN })
    server.down = true
    await t.engine.syncNow()
    expect(t.engine.getStatus()).toMatchObject({ state: 'error', nextRetryAt: null })
    expect(t.timers.box.delays()).toEqual([])
    expect(await t.timers.box.intervals[0]()).toBeFalsy()
  })

  it('인터넷이 끊겨 있으면 요청하지 않고 기다렸다가, 연결되면 바로 보낸다 (2-2 완료 기준)', async () => {
    const t = setup()
    t.engine.start()
    await t.engine.connect({ url: URL, token: TOKEN })
    t.online.value = false
    t.pc.store.apply((s, ctx) => addDepartment(s, '끊긴 동안', ctx))
    expect(await t.engine.syncNow()).toMatchObject({ code: 'OFFLINE' })
    expect(t.engine.getStatus()).toMatchObject({ state: 'offline', pending: 1 })
    expect(await t.timers.box.intervals[0]()).toBeFalsy()
    t.online.value = true
    await t.timers.box.listeners.online()
    expect(t.engine.getStatus()).toMatchObject({ state: 'ok', pending: 0 })
    expect((await t.server.client.request('ping')).counts.departments).toBe(1)
  })

  it('상태는 같은 PC의 다른 탭과 함께 쓴다', async () => {
    const kv = memoryKv()
    const server = createSheetServer()
    const tabA = setup(server, { kv })
    const tabB = setup(server, { kv })
    const seen = []
    tabB.engine.subscribe((s) => seen.push(s.state))
    await tabA.engine.connect({ url: URL, token: TOKEN })
    expect(tabB.engine.getStatus()).toMatchObject({ connected: true, state: 'ok' })
    tabB.engine.refresh()
    expect(seen).toEqual(['ok'])
  })

  it('다시 시도를 맡은 탭이 닫혀도, 시각이 지나면 다른 탭의 1분 타이머가 맞춘다', async () => {
    const kv = memoryKv()
    const server = createSheetServer()
    const proxy = { request: async (action, payload) => (server.down ? { ok: false, code: 'NETWORK', error: '끊김' } : server.client.request(action, payload)) }
    const tabA = setup({ client: proxy }, { kv })
    const tabB = setup({ client: proxy }, { kv })
    tabB.engine.start()
    await tabA.engine.connect({ url: URL, token: TOKEN })
    server.down = true
    await tabA.engine.syncNow()
    server.down = false
    expect(await tabB.timers.box.intervals[0]()).toBeFalsy()
    tabB.clock.ms += 31_000
    expect(await tabB.timers.box.intervals[0]()).toMatchObject({ ok: true })
  })

  it('맞추는 중에 탭을 닫아 오래 남은 「맞추는 중」은 무시한다', async () => {
    const t = setup()
    await t.engine.connect({ url: URL, token: TOKEN })
    t.kv.setItem(SYNC_STATUS_KEY, JSON.stringify({ state: 'syncing', at: '2026-12-24T09:50:00.000Z' }))
    expect(t.engine.getStatus().state).toBe('idle')
  })

  it('시트가 받지 않은 기록은 이유와 함께 남긴다', async () => {
    const server = createSheetServer()
    const proxy = { request: async (action, payload) => {
      const res = await server.client.request(action, payload)
      return action === 'push' ? { ...res, rejected: [{ table: 'departments', id: 'x', reason: '기록이 너무 깁니다.' }] } : res
    } }
    const t = setup({ client: proxy })
    t.pc.store.apply((s, ctx) => addDepartment(s, '부서', ctx))
    await t.engine.connect({ url: URL, token: TOKEN })
    expect(t.engine.getStatus().rejected).toEqual([{ table: 'departments', id: 'x', reason: '기록이 너무 깁니다.' }])
  })
})
