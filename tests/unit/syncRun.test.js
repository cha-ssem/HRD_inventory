// PC 두 대가 같은 시트에 연결했을 때 (Step 2-1 완료 기준: 두 PC에서 같은 숫자)
import { describe, expect, it } from 'vitest'
import { buildSampleState } from '../../src/data/sampleData.js'
import { dashboardStats } from '../../src/domain/dashboard.js'
import { addDepartment, renameDepartment } from '../../src/domain/organization.js'
import { createIssuance } from '../../src/domain/issuances.js'
import { applyRecord } from '../../src/sync/records.js'
import { runSync } from '../../src/sync/syncRun.js'
import { createPc, createSheetServer } from '../support/twoPcs.js'

const TODAY = '2026-12-24'
const sync = (server, pc, mode) => runSync({ client: server.client, store: pc.store, meta: pc.metaBox.meta, saveMeta: pc.saveMeta, mode })
const stats = (pc) => dashboardStats(pc.store.getState(), TODAY)

describe('처음 연결', () => {
  it('빈 시트에 첫 PC 데이터를 올리고, 두 번째 PC(빈 상태)는 시트 데이터를 받아 같은 숫자를 본다', async () => {
    const server = createSheetServer()
    const a = createPc('a')
    const b = createPc('b')
    a.store.replace(buildSampleState(TODAY))
    const first = await sync(server, a)
    expect(first).toMatchObject({ ok: true, received: 0 })
    expect(first.sent).toBeGreaterThan(300)
    const second = await sync(server, b)
    expect(second).toMatchObject({ ok: true, sent: 0 })
    expect(stats(b)).toEqual(stats(a))
    expect(b.store.getState().employees).toEqual(a.store.getState().employees)
    expect(await sync(server, a)).toMatchObject({ ok: true, received: 0, sent: 0 })
  })
  it('시트와 이 PC에 모두 데이터가 있으면 고르라고 하고, 고른 대로 맞춘다', async () => {
    const server = createSheetServer()
    const a = createPc('a')
    const b = createPc('b')
    a.store.replace(buildSampleState(TODAY))
    await sync(server, a)
    b.store.apply((s, ctx) => addDepartment(s, 'B의 부서', ctx))
    const asked = await sync(server, b)
    expect(asked).toMatchObject({ ok: false, code: 'NEEDS_CHOICE' })
    expect(asked.total).toBeGreaterThan(300)
    expect(await sync(server, b, 'adopt')).toMatchObject({ ok: true })
    expect(b.store.getState().departments.map((d) => d.name)).not.toContain('B의 부서')
    expect(stats(b)).toEqual(stats(a))
  })
  it('[이 PC 데이터로 시트 바꾸기]는 시트를 비우고 이 PC 데이터를 올린다. 다른 PC는 다시 받는다', async () => {
    const server = createSheetServer()
    const a = createPc('a')
    const b = createPc('b')
    a.store.replace(buildSampleState(TODAY))
    await sync(server, a)
    b.store.apply((s, ctx) => addDepartment(s, 'B만의 부서', ctx))
    expect(await sync(server, b, 'upload')).toMatchObject({ ok: true })
    expect((await server.client.request('ping')).counts.employees).toBe(0)
    expect(await sync(server, a)).toMatchObject({ ok: false, code: 'NEEDS_CHOICE' })
    expect(await sync(server, a, 'adopt')).toMatchObject({ ok: true })
    expect(a.store.getState().departments.map((d) => d.name)).toEqual(['B만의 부서'])
  })
})

describe('연결한 뒤', () => {
  const connected = async () => {
    const server = createSheetServer()
    const a = createPc('a')
    const b = createPc('b')
    a.store.replace(buildSampleState(TODAY))
    await sync(server, a)
    await sync(server, b)
    return { server, a, b }
  }

  it('한 PC에서 입력한 것이 다른 PC에 나타난다 (양쪽 모두)', async () => {
    const { server, a, b } = await connected()
    a.store.apply((s, ctx) => addDepartment(s, 'A에서 추가', ctx))
    b.store.apply((s, ctx) => addDepartment(s, 'B에서 추가', ctx))
    expect(await sync(server, a)).toMatchObject({ ok: true, sent: 1 })
    expect(await sync(server, b)).toMatchObject({ ok: true, received: 1, sent: 1 })
    expect(await sync(server, a)).toMatchObject({ ok: true, received: 1, sent: 0 })
    const names = (pc) => pc.store.getState().departments.map((d) => d.name).toSorted()
    expect(names(a)).toEqual(names(b))
    expect(names(a)).toEqual(expect.arrayContaining(['A에서 추가', 'B에서 추가']))
  })
  it('같은 기록을 두 PC가 고치면 먼저 올린 쪽이 남고, 뒤에 맞춘 PC에 겹친 기록으로 알린다 (2-3)', async () => {
    const { server, a, b } = await connected()
    const id = a.store.getState().departments[0].id
    a.store.apply((s, ctx) => renameDepartment(s, id, '먼저 올림', ctx))
    b.store.apply((s, ctx) => renameDepartment(s, id, '뒤에 올림', { ...ctx, now: () => '2099-01-01T00:00:00.000Z' }))
    expect((await sync(server, a)).conflicts).toEqual([])
    const second = await sync(server, b)
    expect(second.conflicts).toHaveLength(1)
    expect(second.conflicts[0].mine.name).toBe('뒤에 올림')
    await sync(server, a)
    const nameIn = (pc) => pc.store.getState().departments.find((d) => d.id === id).name
    expect(nameIn(a)).toBe('먼저 올림')
    expect(nameIn(b)).toBe('먼저 올림')
  })
  it('두 PC가 동시에 맞춰서 받기를 지나친 경우에도 시트가 덮어쓰기를 막는다', async () => {
    const { server, a, b } = await connected()
    const id = a.store.getState().departments[0].id
    a.store.apply((s, ctx) => renameDepartment(s, id, 'A', ctx))
    b.store.apply((s, ctx) => renameDepartment(s, id, 'B', ctx))
    const realRequest = server.client.request
    const pullFirst = { request: async (action, payload) => realRequest(action, payload) }
    // B가 받기를 마친 뒤, 보내기 직전에 A가 먼저 보낸다
    const bClient = { request: async (action, payload) => {
      if (action === 'push') await runSync({ client: pullFirst, store: a.store, meta: a.metaBox.meta, saveMeta: a.saveMeta })
      return realRequest(action, payload)
    } }
    const result = await runSync({ client: bClient, store: b.store, meta: b.metaBox.meta, saveMeta: b.saveMeta })
    expect(result.conflicts.map((c) => c.mine.name)).toEqual(['B'])
    expect(b.store.getState().departments.find((d) => d.id === id).name).toBe('A')
  })
  it('인터넷이 끊기면 실패를 알리고, 입력은 남아 있다가 다음에 보내진다', async () => {
    const { server, a, b } = await connected()
    a.store.apply((s, ctx) => addDepartment(s, '끊긴 동안 입력', ctx))
    server.setOffline(true)
    expect(await sync(server, a)).toMatchObject({ ok: false, code: 'NETWORK' })
    server.setOffline(false)
    expect(await sync(server, a)).toMatchObject({ ok: true, sent: 1 })
    await sync(server, b)
    expect(b.store.getState().departments.map((d) => d.name)).toContain('끊긴 동안 입력')
  })
  it('접속 키가 틀리면 아무것도 바꾸지 않고 알린다', async () => {
    const { a } = await connected()
    const wrong = { request: async () => ({ ok: false, code: 'UNAUTHORIZED', error: '접속 키가 맞지 않습니다.' }) }
    const before = a.store.getState()
    expect(await runSync({ client: wrong, store: a.store, meta: a.metaBox.meta, saveMeta: a.saveMeta })).toMatchObject({ code: 'UNAUTHORIZED' })
    expect(a.store.getState()).toBe(before)
  })
})

describe('증명서 발급 대장', () => {
  const issueOne = (pc) => pc.store.apply((s, ctx) => createIssuance(s, { employeeId: s.employees[0].id, type: '재직증명서', items: [] }, TODAY, ctx))
  it('발급 기록과 회사 정보가 다른 PC에도 보인다', async () => {
    const server = createSheetServer()
    const [a, b] = [createPc('a'), createPc('b')]
    a.store.replace(buildSampleState(TODAY))
    await sync(server, a)
    await sync(server, b)
    expect(b.store.getState().issuances).toEqual(a.store.getState().issuances)
    expect(b.store.getState().settings.company).toEqual(a.store.getState().settings.company)
  })
  it('Apps Script가 예전 버전이면 발급 기록만 남기고 나머지는 보낸다. 새로 배포하면 보낸다', async () => {
    const server = createSheetServer()
    const a = createPc('a')
    a.store.replace(buildSampleState(TODAY))
    const tables = [...server.gs.context.TABLES]
    server.gs.context.TABLES = tables.filter((t) => t !== 'issuances')
    issueOne(a)
    const result = await sync(server, a)
    expect(result.ok).toBe(true)
    expect(result.rejected).toHaveLength(4)
    expect(result.rejected[0]).toMatchObject({ table: 'issuances', reason: expect.stringContaining('새 버전') })
    expect((await server.client.request('ping')).counts.employees).toBe(30)
    server.gs.context.TABLES = tables
    expect(await sync(server, a)).toMatchObject({ ok: true, sent: 4, rejected: [] })
  })
  it('회사 정보를 모르는 예전 화면이 설정을 보내도 회사 정보는 남는다', () => {
    const state = buildSampleState(TODAY)
    const next = applyRecord(state, 'settings', { id: 'settings', ranks: ['사원'], annualLeaveRule: state.settings.annualLeaveRule, updatedAt: 'z' })
    expect(next.ranks).toEqual(['사원'])
    expect(next.settings.company).toEqual(state.settings.company)
  })
})

describe('표가 늘어난 뒤', () => {
  it('새 표를 모르던 화면이 건너뛴 기록을, 새로고침한 뒤 받는다', async () => {
    const server = createSheetServer()
    const [a, b] = [createPc('a'), createPc('b')]
    a.store.replace(buildSampleState(TODAY))
    await sync(server, a)
    await sync(server, b)
    a.store.apply((s, ctx) => createIssuance(s, { employeeId: s.employees[0].id, type: '재직증명서', items: [] }, TODAY, ctx))
    await sync(server, a)
    // b는 예전 화면이라 기록을 건너뛰고 받은 위치만 올렸다
    b.metaBox.meta = { ...b.metaBox.meta, revision: (await server.client.request('ping')).revision, tables: undefined }
    b.store.apply((s, ctx) => addDepartment(s, '보내기 전 입력', ctx))
    expect(await sync(server, b)).toMatchObject({ ok: true, received: 1, sent: 1, conflicts: [] })
    expect(b.store.getState().issuances).toEqual(a.store.getState().issuances)
    expect(await sync(server, b)).toMatchObject({ ok: true, received: 0, sent: 0 })
  })
})
