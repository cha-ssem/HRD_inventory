// Step 2-3 겹친 기록 (src/sync/conflicts.js, records.js mergeRemote)
import { describe, expect, it } from 'vitest'
import { buildSampleState } from '../../src/data/sampleData.js'
import { createEmptyState } from '../../src/domain/defaults.js'
import { addConflicts, diffFields, removeConflict, sameContent, useMine } from '../../src/sync/conflicts.js'
import { mergeRemote } from '../../src/sync/records.js'

const dept = (id, updatedAt, name = id, extra = {}) => ({ id, name, active: true, createdAt: 't0', updatedAt, ...extra })
const withDepts = (...depts) => ({ ...createEmptyState(), departments: depts })
const ctx = { newId: () => 'n', now: () => '2026-12-25T09:00:00.000Z' }

describe('겹침 판단 (받은 기록 합치기)', () => {
  it('이 PC만 고쳤으면 받지 않는다 (다음에 보낸다)', () => {
    const result = mergeRemote(withDepts(dept('d1', 't5', '이 PC')), { departments: { d1: 't1' } }, { departments: [dept('d1', 't1', '원래')] })
    expect(result.state.departments[0].name).toBe('이 PC')
    expect(result.conflicts).toEqual([])
  })
  it('양쪽이 따로 고쳤으면 시트 내용을 두고, 이 PC 내용은 겹친 기록으로 보관한다 (시각이 이 PC가 더 늦어도)', () => {
    const mine = dept('d1', 't9', '이 PC')
    const theirs = dept('d1', 't3', '다른 PC')
    const result = mergeRemote(withDepts(mine), { departments: { d1: 't1' } }, { departments: [theirs] })
    expect(result.state.departments[0].name).toBe('다른 PC')
    expect(result.snapshot.departments.d1).toBe('t3')
    expect(result.conflicts).toEqual([{ key: 'departments:d1', table: 'departments', id: 'd1', mine, theirs }])
  })
  it('양쪽이 같은 내용으로 고쳤거나 기록용 칸만 다르면 겹침으로 보지 않는다', () => {
    const result = mergeRemote(withDepts(dept('d1', 't9', '같음', { cancelledAt: 'a' })), { departments: { d1: 't1' } }, { departments: [dept('d1', 't3', '같음', { cancelledAt: 'b' })] })
    expect(result.conflicts).toEqual([])
    expect(result.state.departments[0].updatedAt).toBe('t3')
  })
  it('설정(직급·연차 규칙)도 겹침을 찾는다', () => {
    const state = { ...createEmptyState(), ranks: ['사원', '이 PC 직급'], settings: { annualLeaveRule: createEmptyState().settings.annualLeaveRule, updatedAt: 't9' } }
    const remote = { id: 'settings', ranks: ['사원', '다른 PC 직급'], annualLeaveRule: state.settings.annualLeaveRule, updatedAt: 't3' }
    const result = mergeRemote(state, { settings: { settings: 't1' } }, { settings: [remote] })
    expect(result.state.ranks).toEqual(['사원', '다른 PC 직급'])
    expect(result.conflicts[0]).toMatchObject({ key: 'settings:settings', mine: { ranks: ['사원', '이 PC 직급'] } })
  })
})

describe('같은 순간에 고친 경우', () => {
  it('고친 시각이 똑같아도 내용이 다르면 겹침으로 본다', () => {
    const result = mergeRemote(withDepts(dept('d1', 't5', '이 PC')), { departments: { d1: 't1' } }, { departments: [dept('d1', 't5', '다른 PC')] })
    expect(result.conflicts).toHaveLength(1)
    expect(result.state.departments[0].name).toBe('다른 PC')
  })
})

describe('비교와 목록', () => {
  it('내용 비교는 칸 순서와 기록용 칸을 무시한다', () => {
    expect(sameContent({ a: 1, b: 2, updatedAt: 'x' }, { b: 2, a: 1, updatedAt: 'y' })).toBe(true)
    expect(sameContent({ a: 1 }, { a: 2 })).toBe(false)
  })
  it('다른 항목만 골라 보여 준다', () => {
    const mine = { id: 'e', empNo: 'A1', job: '생산관리', rank: '대리', updatedAt: 't9', createdAt: 't0' }
    const theirs = { id: 'e', empNo: 'A1', job: '품질관리', rank: '대리', updatedAt: 't3', createdAt: 't0' }
    expect(diffFields(mine, theirs)).toEqual([{ field: 'job', mine: '생산관리', theirs: '품질관리' }])
  })
  it('같은 기록이 다시 겹치면 최신 것으로 바꾸고, 지우면 목록에서 빠진다', () => {
    const list = addConflicts([], [{ key: 'departments:d1', mine: { v: 1 } }], 'at1')
    const next = addConflicts(list, [{ key: 'departments:d1', mine: { v: 2 } }, { key: 'courses:c1', mine: {} }], 'at2')
    expect(next.map((c) => [c.key, c.mine.v, c.at])).toEqual([['departments:d1', 2, 'at2'], ['courses:c1', undefined, 'at2']])
    expect(removeConflict(next, 'courses:c1').map((c) => c.key)).toEqual(['departments:d1'])
  })
  it('겹친 기록이 많아도 말없이 지우지 않는다', () => {
    const found = Array.from({ length: 150 }, (_, i) => ({ key: `departments:d${i}`, mine: {} }))
    expect(addConflicts([], found, 'at1')).toHaveLength(150)
  })
})

describe('[이 PC 내용으로 바꾸기]', () => {
  it('보관한 내용을 지금 시각으로 다시 저장한다', () => {
    const state = withDepts(dept('d1', 't3', '다른 PC'))
    const result = useMine(state, { table: 'departments', id: 'd1', mine: dept('d1', 't9', '이 PC') }, ctx)
    expect(result.ok).toBe(true)
    expect(result.state.departments[0]).toMatchObject({ name: '이 PC', updatedAt: '2026-12-25T09:00:00.000Z' })
  })
  it('사번·이름이 다른 기록과 겹치면 저장하지 않고 알린다', () => {
    const sample = buildSampleState('2026-12-24')
    const [first, second] = sample.employees
    const result = useMine(sample, { table: 'employees', id: second.id, mine: { ...second, empNo: first.empNo } }, ctx)
    expect(result.error).toBe(`사번 ${first.empNo}은 다른 직원이 쓰고 있어 바꿀 수 없습니다. [시트 내용 그대로 두기]를 고른 뒤 다시 입력해 주세요.`)
    const dup = useMine(withDepts(dept('d1', 't', '생산'), dept('d2', 't', '품질')), { table: 'departments', id: 'd2', mine: dept('d2', 't', '생산') }, ctx)
    expect(dup.error).toMatch(/「생산」은 다른 기록이 쓰고 있어/)
  })
  it('부서가 없어진 직원 내용은 저장하지 않는다', () => {
    const sample = buildSampleState('2026-12-24')
    const emp = sample.employees[0]
    expect(useMine(sample, { table: 'employees', id: emp.id, mine: { ...emp, deptId: 'gone' } }, ctx).error).toBe('이 PC 내용의 부서가 시트에 없어 바꿀 수 없습니다.')
  })
  it('설정 기록도 되돌릴 수 있다', () => {
    const rule = { firstYearMonthly: true, base: 16, addEveryYears: 2, max: 25 }
    const result = useMine(createEmptyState(), { table: 'settings', id: 'settings', mine: { id: 'settings', ranks: ['사원'], annualLeaveRule: rule, updatedAt: 't' } }, ctx)
    expect(result.state.ranks).toEqual(['사원'])
    expect(result.state.settings).toEqual({ annualLeaveRule: rule, updatedAt: '2026-12-25T09:00:00.000Z' })
  })
})
