import { describe, expect, it } from 'vitest'
import { searchRecords } from '../../src/domain/recordSearch.js'

const employees = [
  { id: 'e1', name: '김하늘', empNo: 'HR-1001' },
  { id: 'e2', name: '이바다', empNo: 'HR-1002', status: '퇴사' },
]
const records = [
  { id: 'a', employeeId: 'e1', date: '2026-01-10', courseId: 'c1' },
  { id: 'b', employeeId: 'e2', date: '2026-03-05', courseId: 'c2' },
  { id: 'c', employeeId: 'e1', date: '2026-03-31', courseId: 'c2', cancelled: true },
]
const ids = (filters, list = records) => searchRecords(list, employees, filters).rows.map((r) => r.id)

describe('지난 기록 찾기', () => {
  it('조건이 없으면 취소한 기록까지 모두, 최근 날짜부터 나온다', () => {
    expect(ids({})).toEqual(['c', 'b', 'a'])
  })
  it('이름이나 사번의 일부로 찾고, 퇴사한 직원도 찾는다', () => {
    expect(ids({ query: ' 바다 ' })).toEqual(['b'])
    expect(ids({ query: 'hr-1001' })).toEqual(['c', 'a'])
    expect(ids({ query: '없는사람' })).toEqual([])
  })
  it('기간은 시작일과 종료일을 포함하고, 한쪽만 넣어도 된다', () => {
    expect(ids({ from: '2026-03-05', to: '2026-03-31' })).toEqual(['c', 'b'])
    expect(ids({ to: '2026-03-04' })).toEqual(['a'])
    expect(ids({ from: '2026-03-06' })).toEqual(['c'])
  })
  it('과정과 다른 조건을 함께 쓴다', () => {
    expect(ids({ courseId: 'c2', query: '하늘' })).toEqual(['c'])
  })
  it('여러 날 휴가는 기간과 하루라도 겹치면 나온다', () => {
    const leaves = [{ id: 'v', employeeId: 'e1', startDate: '2026-04-29', endDate: '2026-05-02' }]
    expect(ids({ from: '2026-05-01', to: '2026-05-31' }, leaves)).toEqual(['v'])
    expect(ids({ from: '2026-05-03' }, leaves)).toEqual([])
  })
  it('시작일이 종료일보다 늦으면 이유를 알려 준다', () => {
    const result = searchRecords(records, employees, { from: '2026-04-01', to: '2026-03-01' })
    expect(result).toEqual({ rows: [], error: '시작일이 종료일보다 늦습니다. 기간을 확인해 주세요.' })
  })
  it('같은 날 기록은 나중에 적은 것이 먼저이고, 원래 목록은 바꾸지 않는다', () => {
    const list = Object.freeze([
      { id: 'x', employeeId: 'e1', date: '2026-01-01', createdAt: '1' }, { id: 'y', employeeId: 'e1', date: '2026-01-01', createdAt: '2' },
    ])
    expect(ids({}, list)).toEqual(['y', 'x'])
  })
})
