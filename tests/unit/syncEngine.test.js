// 시트 연결 상태와 자동 맞추기 (src/sync/engine.js)
import { describe, expect, it } from 'vitest'
import { buildSampleState } from '../../src/data/sampleData.js'
import { createEmptyState } from '../../src/domain/defaults.js'
import { addDepartment, renameDepartment } from '../../src/domain/organization.js'
import { SYNC_CONFLICTS_KEY, SYNC_KEY, SYNC_STATUS_KEY, createSyncEngine } from '../../src/sync/engine.js'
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
  it('시트가 받지 않은 기록만 남으면 몇 초마다 다시 보내지 않는다', async () => {
    const server = createSheetServer()
    server.gs.context.TABLES = server.gs.context.TABLES.filter((name) => name !== 'issuances')
    const t = setup(server)
    t.pc.store.replace(buildSampleState('2026-12-24'))
    await t.engine.connect({ url: URL, token: TOKEN })
    expect(t.engine.getStatus()).toMatchObject({ state: 'ok', pending: 3 })
    expect(t.timers.box.timeouts).toHaveLength(0)
  })
})

describe('Step 2-3 겹친 기록', () => {
  const twoPcs = async () => {
    const server = createSheetServer()
    const a = setup(server)
    const b = setup(server)
    a.pc.store.replace(buildSampleState('2026-12-24'))
    await a.engine.connect({ url: URL, token: TOKEN })
    await b.engine.connect({ url: URL, token: TOKEN })
    const id = a.pc.store.getState().departments[0].id
    a.pc.store.apply((s, ctx) => renameDepartment(s, id, '먼저 올림', ctx))
    b.pc.store.apply((s, ctx) => renameDepartment(s, id, '뒤에 올림', ctx))
    await a.engine.syncNow()
    await b.engine.syncNow()
    const nameIn = (t) => t.pc.store.getState().departments.find((d) => d.id === id).name
    return { a, b, id, nameIn }
  }

  it('겹친 기록을 보관하고 상태에 건수를 남긴다', async () => {
    const { b, id, nameIn } = await twoPcs()
    expect(nameIn(b)).toBe('먼저 올림')
    expect(b.engine.getStatus().conflicts).toEqual([expect.objectContaining({ key: `departments:${id}`, at: '2026-12-24T10:00:00.000Z', mine: expect.objectContaining({ name: '뒤에 올림' }) })])
  })
  it('[시트 내용 그대로 두기]는 목록에서만 뺀다', async () => {
    const { b, id, nameIn } = await twoPcs()
    expect(b.engine.resolveConflict(`departments:${id}`, 'sheet')).toMatchObject({ ok: true })
    expect(b.engine.getStatus().conflicts).toEqual([])
    expect(nameIn(b)).toBe('먼저 올림')
  })
  it('[이 PC 내용으로 바꾸기]는 다시 저장해서 다른 PC까지 반영한다', async () => {
    const { a, b, id, nameIn } = await twoPcs()
    expect(b.engine.resolveConflict(`departments:${id}`, 'mine')).toMatchObject({ ok: true })
    expect(nameIn(b)).toBe('뒤에 올림')
    expect(b.engine.getStatus()).toMatchObject({ conflicts: [], pending: 1 })
    await b.engine.syncNow()
    await a.engine.syncNow()
    expect(nameIn(a)).toBe('뒤에 올림')
    expect(a.engine.getStatus().conflicts).toEqual([])
  })
  it('없는 항목을 고르면 알린다. 전체 교체하면 목록을 비운다', async () => {
    const { b } = await twoPcs()
    expect(b.engine.resolveConflict('departments:none', 'mine').error).toBe('이미 처리한 겹친 기록입니다.')
    b.engine.start()
    b.pc.store.replace(createEmptyState())
    expect(b.engine.getStatus().conflicts).toEqual([])
  })

  // 저장 공간이 부족해 겹친 기록만 저장하지 못하는 브라우저
  const fullKv = () => {
    const kv = memoryKv()
    const full = { value: true }
    const setItem = (k, v) => {
      if (full.value && k === SYNC_CONFLICTS_KEY) throw new Error('QuotaExceededError')
      kv.setItem(k, v)
    }
    return { kv: { ...kv, setItem }, full }
  }
  const nameOf = (t, id) => t.pc.store.getState().departments.find((d) => d.id === id).name

  it('받다가 겹친 기록을 보관하지 못하면 이 PC 내용을 그대로 두고 알린다. 공간이 생기면 이어서 처리한다', async () => {
    const server = createSheetServer()
    const { kv, full } = fullKv()
    const a = setup(server)
    const b = setup(server, { kv })
    a.pc.store.replace(buildSampleState('2026-12-24'))
    await a.engine.connect({ url: URL, token: TOKEN })
    await b.engine.connect({ url: URL, token: TOKEN })
    const id = a.pc.store.getState().departments[0].id
    a.pc.store.apply((s, ctx) => renameDepartment(s, id, '먼저 올림', ctx))
    b.pc.store.apply((s, ctx) => renameDepartment(s, id, '뒤에 올림', ctx))
    await a.engine.syncNow()

    expect(await b.engine.syncNow()).toMatchObject({ ok: false, code: 'CONFLICT_NOT_SAVED' })
    expect(nameOf(b, id)).toBe('뒤에 올림')
    expect(b.engine.getStatus()).toMatchObject({ state: 'error', pending: 1, conflicts: [] })
    expect(b.engine.getStatus().message).toMatch(/저장 공간이 부족/)

    full.value = false
    expect(await b.engine.syncNow()).toMatchObject({ ok: true })
    expect(nameOf(b, id)).toBe('먼저 올림')
    expect(b.engine.getStatus().conflicts.map((c) => c.mine.name)).toEqual(['뒤에 올림'])
  })

  it('보내다가 시트가 돌려보낸 겹친 기록도, 보관하지 못하면 이 PC 내용을 그대로 둔다', async () => {
    const server = createSheetServer()
    const { kv } = fullKv()
    const a = setup(server)
    const hook = { beforePush: async () => {} }
    const client = { request: async (action, payload) => {
      if (action === 'push') await hook.beforePush()
      return server.client.request(action, payload)
    } }
    const b = setup({ client }, { kv })
    a.pc.store.replace(buildSampleState('2026-12-24'))
    await a.engine.connect({ url: URL, token: TOKEN })
    await b.engine.connect({ url: URL, token: TOKEN })
    const id = a.pc.store.getState().departments[0].id
    b.pc.store.apply((s, ctx) => renameDepartment(s, id, '뒤에 올림', ctx))
    // B가 받기를 마친 뒤 보내기 직전에, 다른 PC의 변경이 시트에 먼저 들어간다
    hook.beforePush = async () => {
      const original = a.pc.store.getState().departments[0]
      const { dataVersion } = await server.client.request('ping')
      const pushed = await server.client.request('push', {
        dataVersion,
        records: { departments: [{ ...original, name: '먼저 올림', updatedAt: '2098-01-01T00:00:00.000Z' }] },
        bases: { departments: { [id]: original.updatedAt } },
      })
      expect(pushed.accepted).toHaveLength(1)
    }

    expect(await b.engine.syncNow()).toMatchObject({ ok: false, code: 'CONFLICT_NOT_SAVED' })
    expect(nameOf(b, id)).toBe('뒤에 올림')
  })
})

describe('Step 2-4 수료증 읽기 요청', () => {
  it('연결했을 때만 보내고, 보통 요청보다 오래 기다린다', async () => {
    const seen = []
    const engine = createSyncEngine({
      store: createPc('a').store, kv: memoryKv(), timers: fakeTimers(), isOnline: () => true,
      createClient: (config, options) => ({ request: async (action, payload) => {
        seen.push({ action, payload, options })
        return action === 'readCertificate' ? { ok: true } : { ok: false, code: 'UNAUTHORIZED', error: 'x' }
      } }),
    })
    expect(await engine.readCertificate({ requestId: 'r', image: 'QUJD' })).toMatchObject({ ok: false, code: 'NOT_CONNECTED' })
    await engine.connect({ url: URL, token: TOKEN })
    expect(await engine.readCertificate({ requestId: 'r', image: 'QUJD' })).toEqual({ ok: true })
    expect(seen.at(-1)).toEqual({ action: 'readCertificate', payload: { requestId: 'r', image: 'QUJD' }, options: { timeoutMs: 90_000 } })
  })
})
