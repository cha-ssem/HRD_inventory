// Apps Script 서버(apps-script/*.gs): 접속 키, 기록 주고받기, 덮어쓰기 방지
import { describe, expect, it } from 'vitest'
import { loadAppsScript } from '../support/fakeGoogle.js'

const TOKEN = 'a'.repeat(32)
const server = () => {
  const gs = loadAppsScript({ properties: { APP_TOKEN: TOKEN } })
  return { ...gs, call: (action, body = {}) => gs.post({ ...body, action, token: TOKEN }) }
}
const emp = (id, updatedAt, extra = {}) => ({ id, empNo: `A${id}`, name: `직원${id}`, updatedAt, ...extra })

describe('접속 키와 요청 형식', () => {
  it('접속 키가 틀리면 거절한다', () => {
    const gs = server()
    expect(gs.post({ action: 'ping', token: 'b'.repeat(32) }).code).toBe('UNAUTHORIZED')
    expect(gs.post({ action: 'ping' }).code).toBe('UNAUTHORIZED')
  })
  it('형식이 틀리거나 모르는 요청은 거절한다', () => {
    const gs = server()
    expect(JSON.parse(gs.context.doPost({ postData: { contents: '{bad' } }).text).code).toBe('BAD_REQUEST')
    expect(gs.call('drop').code).toBe('UNKNOWN_ACTION')
    expect(gs.call('push', { records: { salary: [] } }).error).toBe('알 수 없는 표입니다: salary')
  })
  it('다른 기기가 저장 중이면 기다리라고 알린다', () => {
    const gs = loadAppsScript({ properties: { APP_TOKEN: TOKEN }, tryLock: () => false })
    expect(gs.post({ action: 'push', token: TOKEN, records: {} }).code).toBe('BUSY')
  })
  it('setup은 탭을 만들고 접속 키를 한 번만 만든다', () => {
    const gs = loadAppsScript()
    gs.context.setup()
    const first = gs.props.APP_TOKEN
    gs.context.setup()
    expect(gs.props.APP_TOKEN).toBe(first)
    expect(Object.keys(gs.sheets)).toHaveLength(13)
    expect(gs.sheets.employees.cells[0]).toEqual(['id', 'rev', 'updatedAt', 'summary', 'data'])
    gs.context.rotateToken()
    expect(gs.props.APP_TOKEN).not.toBe(first)
  })
})

describe('기록 올리기·받기', () => {
  it('올린 기록을 받고, 같은 기록을 다시 올려도 한 번만 남는다 (SYNC-02)', () => {
    const gs = server()
    const pushed = gs.call('push', { records: { employees: [emp('1', 't1'), emp('2', 't1')] } })
    expect(pushed.accepted).toHaveLength(2)
    expect(pushed.revision).toBe(1)
    expect(gs.call('push', { records: { employees: [emp('1', 't1')] } }).revision).toBe(1)
    const pulled = gs.call('pull', { since: 0 })
    expect(pulled.records.employees.map((e) => e.id)).toEqual(['1', '2'])
    expect(gs.call('ping').counts.employees).toBe(2)
  })
  it('since 이후에 바뀐 기록만 준다', () => {
    const gs = server()
    gs.call('push', { records: { employees: [emp('1', 't1')] } })
    gs.call('push', { records: { departments: [{ id: 'd1', name: '생산', updatedAt: 't2' }] } })
    const pulled = gs.call('pull', { since: 1 })
    expect(pulled.records).toEqual({ departments: [{ id: 'd1', name: '생산', updatedAt: 't2' }] })
    expect(pulled.revision).toBe(2)
  })
  it('시트 쪽이 더 최근에 고쳐졌으면 덮어쓰지 않고 시트 기록을 돌려준다', () => {
    const gs = server()
    gs.call('push', { records: { employees: [emp('1', 't5', { name: '새 이름' })] } })
    const result = gs.call('push', { records: { employees: [emp('1', 't3', { name: '옛 이름' })] } })
    expect(result.accepted).toEqual([])
    expect(result.stale).toEqual([{ table: 'employees', record: emp('1', 't5', { name: '새 이름' }) }])
    expect(gs.call('pull', { since: 0 }).records.employees[0].name).toBe('새 이름')
  })
  it('더 최근 기록은 같은 행을 고친다', () => {
    const gs = server()
    gs.call('push', { records: { employees: [emp('1', 't1'), emp('2', 't1')] } })
    gs.call('push', { records: { employees: [emp('1', 't2', { name: '고침' })] } })
    expect(gs.sheets.employees.getLastRow()).toBe(3)
    expect(gs.call('pull', { since: 1 }).records.employees).toEqual([emp('1', 't2', { name: '고침' })])
  })
  it('번호가 없는 기록은 거절하고 나머지는 저장한다', () => {
    const gs = server()
    const result = gs.call('push', { records: { employees: [{ name: 'x' }, emp('1', 't1')] } })
    expect(result.rejected).toEqual([{ table: 'employees', reason: '번호(id)가 없습니다.' }])
    expect(result.accepted).toHaveLength(1)
  })
  it('한 번에 500건을 넘게 보내면 거절한다', () => {
    const gs = server()
    const many = Array.from({ length: 501 }, (_, i) => emp(String(i), 't'))
    expect(gs.call('push', { records: { attendance: many } }).code).toBe('BAD_REQUEST')
  })
  it('받을 기록이 많으면 나눠서 준다', () => {
    const gs = server()
    for (let n = 0; n < 7; n += 1) {
      gs.call('push', { records: { attendance: Array.from({ length: 500 }, (_, i) => ({ id: `${n}-${i}`, date: '2026-01-01', updatedAt: 't' })) } })
    }
    const first = gs.call('pull', { since: 0 })
    expect(first.more).toBe(true)
    expect(first.records.attendance).toHaveLength(3000)
    const second = gs.call('pull', { since: first.revision })
    expect(second.more).toBe(false)
    expect(second.records.attendance).toHaveLength(500)
  })
})

describe('전체 바꾸기', () => {
  it('모든 기록을 지우고 데이터 묶음 이름을 바꾼다. 예전 이름으로 올리면 거절한다', () => {
    const gs = server()
    const before = gs.call('ping').dataVersion
    gs.call('push', { records: { employees: [emp('1', 't1')] } })
    const replaced = gs.call('replaceAll')
    expect(replaced.dataVersion).not.toBe(before)
    expect(gs.call('ping').total).toBe(0)
    expect(gs.call('push', { dataVersion: before, records: { employees: [emp('2', 't')] } }).code).toBe('DATA_VERSION')
    expect(gs.call('push', { dataVersion: replaced.dataVersion, records: { employees: [emp('2', 't')] } }).accepted).toHaveLength(1)
  })
})

describe('Step 2-3 마지막으로 본 판(base) 비교', () => {
  it('보낸 PC가 마지막으로 본 판과 시트의 판이 다르면 덮어쓰지 않는다 (시각이 더 늦어도)', () => {
    const gs = server()
    gs.call('push', { records: { employees: [emp('1', 't1')] } })
    gs.call('push', { records: { employees: [emp('1', 't3', { name: '다른 PC' })] }, bases: { employees: { 1: 't1' } } })
    const late = gs.call('push', { records: { employees: [emp('1', 't9', { name: '이 PC' })] }, bases: { employees: { 1: 't1' } } })
    expect(late.accepted).toEqual([])
    expect(late.stale[0].record.name).toBe('다른 PC')
  })
  it('판이 같으면 시각이 더 이르더라도 고친다 (PC 시계가 늦은 경우)', () => {
    const gs = server()
    gs.call('push', { records: { employees: [emp('1', 't5')] } })
    const result = gs.call('push', { records: { employees: [emp('1', 't2', { name: '고침' })] }, bases: { employees: { 1: 't5' } } })
    expect(result.accepted).toHaveLength(1)
    expect(gs.call('pull', { since: 0 }).records.employees[0].name).toBe('고침')
  })
  it('판이 달라도 내용이 같으면 받는다. 새 기록(판 없음)인데 같은 번호가 이미 있으면 겹침으로 돌려준다', () => {
    const gs = server()
    gs.call('push', { records: { employees: [emp('1', 't3')] } })
    expect(gs.call('push', { records: { employees: [emp('1', 't3')] }, bases: { employees: { 1: 'old' } } }).accepted).toHaveLength(1)
    expect(gs.call('push', { records: { employees: [emp('1', 't4', { name: 'x' })] }, bases: { employees: {} } }).stale).toHaveLength(1)
  })
})
