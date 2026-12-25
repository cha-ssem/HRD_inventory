// 월별 현황·연차의 요약 카드 (src/domain/statusCards.js)
import { describe, expect, it } from 'vitest'
import { buildSampleState } from '../../src/data/sampleData.js'
import { annualLeaveBalance } from '../../src/domain/leave.js'
import { monthlyStatus } from '../../src/domain/monthlyStatus.js'
import { statusCards } from '../../src/domain/statusCards.js'
import { baseState, employee } from './helpers.js'

const TODAY = '2026-12-25'
const attend = (id, employeeId, date, type, extra = {}) => ({ id, employeeId, date, type, note: '', cancelled: false, ...extra })
const annual = (id, employeeId, date, days) => ({ id, employeeId, leaveTypeId: 'annual', startDate: date, endDate: date, days, note: '', cancelled: false })
const state = {
  ...baseState(),
  employees: [
    employee({ id: 'a', empNo: 'A1', hireDate: '2020-02-23' }), // 연차 기간 끝: 2027-02-22 (59일 뒤)
    employee({ id: 'b', empNo: 'A2', hireDate: '2020-01-05', deptId: 'd2' }), // 끝: 2027-01-04
    employee({ id: 'c', empNo: 'A3', hireDate: '2020-02-25' }), // 끝: 2027-02-24 (61일 뒤)
    employee({ id: 'd', empNo: 'A4', hireDate: '2020-06-01' }),
  ],
  attendance: [
    attend('1', 'a', '2026-12-02', '지각'), attend('2', 'a', '2026-12-03', '결근'), attend('3', 'b', '2026-12-04', '조퇴'), attend('4', 'a', '2026-12-05', '출장'),
    attend('5', 'a', '2026-11-25', '지각'), attend('6', 'a', '2026-11-26', '지각'), attend('7', 'a', '2026-11-03', '지각', { cancelled: true }),
  ],
  leaves: [annual('1', 'd', '2026-12-07', 1), annual('2', 'd', '2026-07-06', 40)],
}
const cards = (options = {}) => statusCards(state, { month: '2026-12', today: TODAY, ...options })
const focused = (focus, options = {}) => monthlyStatus(state, { month: '2026-12', today: TODAY, focus, ...options }).map((r) => r.employee.id)

describe('요약 카드', () => {
  it('지각·조퇴·결근만 세고, 이번 달은 지난달 같은 날까지와 비교한다', () => {
    expect(cards().issues).toEqual({ count: 3, before: 1, beforeMonth: '2026-11', sameDay: true })
  })
  it('지난 달을 고르면 그 전달 전체와 비교한다', () => {
    expect(cards({ month: '2026-11' }).issues).toEqual({ count: 2, before: 0, beforeMonth: '2026-10', sameDay: false })
    expect(statusCards(state, { month: '2026-12', today: '2027-01-15' }).issues).toMatchObject({ count: 3, before: 2, sameDay: false })
  })
  it('지난달에 없는 날짜면 지난달 말일까지 센다', () => {
    const march = { ...state, attendance: [attend('1', 'a', '2026-02-28', '지각'), attend('2', 'a', '2026-03-31', '지각')] }
    expect(statusCards(march, { month: '2026-03', today: '2026-03-31' }).issues).toMatchObject({ count: 1, before: 1 })
  })
  it('휴가 일수와 인원, 연차 초과 인원을 센다', () => {
    expect(cards().leave).toEqual({ days: 1, people: 1 })
    expect(cards().over).toEqual({ people: 1 })
  })
  it('60일 안에 연차 기간이 끝나고 잔여가 남은 직원만 센다', () => {
    const days = ['a', 'b'].reduce((sum, id) => sum + annualLeaveBalance(state, id, TODAY).remaining, 0)
    expect(cards().expiring).toEqual({ people: 2, days })
  })
  it('부서를 고르면 그 부서만 센다', () => {
    expect(cards({ deptId: 'd2' })).toMatchObject({ issues: { count: 1, before: 0 }, leave: { people: 0 }, over: { people: 0 }, expiring: { people: 1 } })
  })
})

describe('카드를 눌렀을 때 나오는 직원', () => {
  it('카드마다 해당 직원만, 없어질 연차는 끝나는 날이 가까운 순서로 나온다', () => {
    expect(focused('issues')).toEqual(['a', 'b'])
    expect(focused('leave')).toEqual(['d'])
    expect(focused('over')).toEqual(['d'])
    expect(focused('expiring')).toEqual(['b', 'a'])
    expect(focused('')).toEqual(['a', 'b', 'c', 'd'])
  })
  it('샘플에서도 카드의 인원과 나오는 직원 수가 같다', () => {
    const sample = buildSampleState(TODAY)
    const options = { month: '2026-12', today: TODAY }
    const result = statusCards(sample, options)
    for (const focus of ['leave', 'over', 'expiring']) expect(monthlyStatus(sample, { ...options, focus })).toHaveLength(result[focus].people)
  })
})
