// 시트와 주고받는 기록 규칙 (src/sync/records.js)
import { describe, expect, it } from 'vitest'
import { buildSampleState } from '../../src/data/sampleData.js'
import { createEmptyState } from '../../src/domain/defaults.js'
import { changedRecords, countRecords, isLocalEmpty, markSent, mergeRemote, takeBatch, toTables, versionOf } from '../../src/sync/records.js'

const dept = (id, updatedAt, name = id) => ({ id, name, active: true, createdAt: 't0', updatedAt })
const withDepts = (...depts) => ({ ...createEmptyState(), departments: depts })

describe('보낼 기록 고르기', () => {
  it('맞춘 시각과 다른 기록만 고른다. 설정은 기록 하나로 보낸다', () => {
    const state = withDepts(dept('d1', 't1'), dept('d2', 't2'))
    const snapshot = { departments: { d1: 't1' }, leaveTypes: Object.fromEntries(state.leaveTypes.map((t) => [t.id, ''])), settings: { settings: '' } }
    expect(changedRecords(state, snapshot)).toEqual({ departments: [dept('d2', 't2')] })
    expect(Object.keys(changedRecords(state, {}))).toEqual(['departments', 'leaveTypes', 'settings'])
    expect(toTables(state).settings[0]).toMatchObject({ id: 'settings', ranks: state.ranks, updatedAt: '' })
  })
  it('묶음은 최대 건수까지만', () => {
    const tables = { a: [1, 2, 3], b: [4, 5] }
    expect(takeBatch(tables, 4)).toEqual({ a: [1, 2, 3], b: [4] })
    expect(countRecords(takeBatch(tables, 2))).toBe(2)
  })
  it('보낸 기록을 맞춘 것으로 표시한다', () => {
    expect(markSent({ departments: { d1: 't0' } }, [{ table: 'departments', id: 'd1', version: 't1' }, { table: 'courses', id: 'c', version: 't' }]))
      .toEqual({ departments: { d1: 't1' }, courses: { c: 't' } })
  })
  it('기본 휴가 종류·직급만 있으면 빈 상태로 본다', () => {
    expect(isLocalEmpty(createEmptyState())).toBe(true)
    expect(isLocalEmpty(withDepts(dept('d1', 't')))).toBe(false)
    expect(versionOf({ createdAt: 'c' })).toBe('c')
  })
})

describe('받은 기록 합치기', () => {
  it('이 PC에 없거나 이 PC에서 고치지 않은 기록은 받는다', () => {
    const state = withDepts(dept('d1', 't1', '생산'))
    const result = mergeRemote(state, { departments: { d1: 't1' } }, { departments: [dept('d1', 't2', '제조'), dept('d2', 't2')] })
    expect(result.taken).toBe(2)
    expect(result.state.departments.map((d) => d.name)).toEqual(['제조', 'd2'])
    expect(result.snapshot.departments).toEqual({ d1: 't2', d2: 't2' })
  })
  it('이 PC에서 고친 뒤 아직 보내지 않은 기록은, 시트 쪽이 더 최근일 때만 받는다', () => {
    const state = withDepts(dept('d1', 't5', '이 PC'))
    const snapshot = { departments: { d1: 't1' } }
    expect(mergeRemote(state, snapshot, { departments: [dept('d1', 't3', '시트')] }).state.departments[0].name).toBe('이 PC')
    expect(mergeRemote(state, snapshot, { departments: [dept('d1', 't9', '시트')] }).state.departments[0].name).toBe('시트')
  })
  it('같은 시각의 기록(방금 보낸 기록)은 화면을 바꾸지 않는다', () => {
    const state = withDepts(dept('d1', 't1'))
    const result = mergeRemote(state, {}, { departments: [dept('d1', 't1')] })
    expect(result.taken).toBe(0)
    expect(result.state).toBe(state)
    expect(result.snapshot.departments.d1).toBe('t1')
  })
  it('설정 기록은 직급·연차 규칙으로 들어간다. 모르는 표는 무시한다', () => {
    const rule = { firstYearMonthly: true, base: 16, addEveryYears: 2, max: 25 }
    const result = mergeRemote(createEmptyState(), {}, { settings: [{ id: 'settings', ranks: ['사원'], annualLeaveRule: rule, updatedAt: 't9' }], salary: [{ id: 'x' }] })
    expect(result.state.ranks).toEqual(['사원'])
    expect(result.state.settings).toEqual({ annualLeaveRule: rule, updatedAt: 't9' })
  })
  it('시트 데이터로 시작(adopt)하면 이 PC 데이터 대신 시트 데이터만 남는다', () => {
    const sample = buildSampleState('2026-12-24')
    const result = mergeRemote(withDepts(dept('x', 't')), {}, toTables(sample), { adopt: true })
    expect(result.ok).toBe(true)
    expect(result.state.departments.map((d) => d.id)).toEqual(sample.departments.map((d) => d.id))
    expect(result.state.employees).toHaveLength(30)
  })
  it('형식이 틀린 기록이 오면 반영하지 않고 이유를 알린다', () => {
    const result = mergeRemote(createEmptyState(), {}, { employees: [{ id: 'e1', updatedAt: 't' }] })
    expect(result.ok).toBe(false)
    expect(result.error).toMatch(/시트에서 받은 데이터 형식이 맞지 않아 반영하지 않았습니다. 직원 1번째 항목/)
  })
})
