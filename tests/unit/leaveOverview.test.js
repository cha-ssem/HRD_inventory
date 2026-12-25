import { describe, expect, it } from 'vitest'
import { attendanceCsv, hasMonthlyRecord, monthlySummary } from '../../src/domain/attendance.js'
import { leaveBalances } from '../../src/domain/leaveBalances.js'
import { monthlyReport } from '../../src/domain/monthlyReport.js'
import { baseState, employee } from './helpers.js'

const leave = (over) => ({ id: 'v', employeeId: 'e1', leaveTypeId: 'annual', startDate: '2026-12-01', endDate: '2026-12-01', days: 1, note: '병원', cancelled: false, ...over })
const withLeaves = (leaves, attendance = []) => ({
  ...baseState(), employees: [employee(), employee({ id: 'e2', empNo: 'A002', name: '이바다', deptId: 'd2' })], leaves, attendance,
})
const leaveDays = (state, options = {}) => monthlySummary(state, { month: '2026-12', ...options })[0].counts.휴가

describe('월별 현황의 휴가 일수', () => {
  it('휴가 기록의 평일 수를 세고, 다른 달로 넘어간 날과 취소한 기록은 뺀다', () => {
    // 2026-12-30(수) ~ 2027-01-04(월): 12월은 수·목 2일
    expect(leaveDays(withLeaves([leave({ startDate: '2026-12-30', endDate: '2027-01-04', days: 4 })]))).toBe(2)
    expect(leaveDays(withLeaves([leave({ cancelled: true })]))).toBe(0)
  })
  it('반차는 0.5일로 센다', () => {
    const half = baseState().leaveTypes.find((t) => t.unit === 'half').id
    expect(leaveDays(withLeaves([leave({ leaveTypeId: half, days: 0.5 })]))).toBe(0.5)
  })
  it('근태에 휴가로 적은 날도 세되, 휴가 기록과 같은 날이면 두 번 세지 않는다', () => {
    const typed = (date) => ({ id: date, employeeId: 'e1', date, type: '휴가', note: '', cancelled: false })
    expect(leaveDays(withLeaves([leave()], [typed('2026-12-01'), typed('2026-12-03')]))).toBe(2)
  })
  it('기준일 뒤의 예정 휴가는 빼서 월간 보고서와 같다', () => {
    const state = withLeaves([leave({ endDate: '2026-12-04', days: 4 })])
    expect(leaveDays(state, { asOf: '2026-12-02' })).toBe(2)
    const report = monthlyReport(state, { month: '2026-12', today: '2026-12-02' })
    expect(report.leaves.reduce((sum, l) => sum + l.days, 0)).toBe(2)
  })
  it('기록이 있는 직원을 가려낸다', () => {
    expect(monthlySummary(withLeaves([leave()]), { month: '2026-12' }).map(hasMonthlyRecord)).toEqual([true, false])
  })
  it('CSV에 휴가 일수는 넣고 종류와 메모는 넣지 않는다', () => {
    const csv = attendanceCsv(withLeaves([leave({ startDate: '2026-12-30', endDate: '2027-01-04', days: 4 })]), { month: '2026-12' })
    expect(csv).toContain('A001,김하늘,생산,2026-12-30 ~ 2026-12-31,휴가,,2')
    expect(csv).not.toContain('병원')
    expect(csv).not.toContain('연차')
  })
})

describe('연차 잔여 목록', () => {
  const state = withLeaves([leave({ employeeId: 'e2', days: 30 })])
  it('부서로 거르고, 잔여가 적은 순서로 보여 준다', () => {
    expect(leaveBalances(state, '2026-12-25', { deptId: 'd2' }).map((r) => r.emp.id)).toEqual(['e2'])
    expect(leaveBalances(state, '2026-12-25').map((r) => r.emp.id)).toEqual(['e1', 'e2'])
    const sorted = leaveBalances(state, '2026-12-25', { sort: 'remaining' })
    expect(sorted.map((r) => r.emp.id)).toEqual(['e2', 'e1'])
    expect(sorted[0].remaining).toBeLessThan(0)
  })
  it('퇴사한 직원은 뺀다', () => {
    expect(leaveBalances({ ...state, employees: [employee({ status: '퇴사' })] }, '2026-12-25')).toEqual([])
  })
})
