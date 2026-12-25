// 근태·휴가 → 월별 현황·연차: 한 직원의 그달 근태와 남은 연차를 한 줄로
import { describe, expect, it } from 'vitest'
import { monthlySummary } from '../../src/domain/attendance.js'
import { annualLeaveBalance } from '../../src/domain/leave.js'
import { monthlyStatus, periodLeftText } from '../../src/domain/monthlyStatus.js'
import { baseState, employee } from './helpers.js'

const TODAY = '2026-12-25'
const attend = (id, employeeId, date, type) => ({ id, employeeId, date, type, note: '', cancelled: false })
const annual = (id, employeeId, startDate, endDate, days) => ({ id, employeeId, leaveTypeId: 'annual', startDate, endDate, days, note: '', cancelled: false })
const state = {
  ...baseState(),
  employees: [
    employee({ id: 'a', empNo: 'A1' }),
    employee({ id: 'b', empNo: 'A2', deptId: 'd2' }),
    employee({ id: 'x', empNo: 'A3', status: '퇴사', leaveDate: '2026-12-10' }),
    employee({ id: 'y', empNo: 'A4', status: '퇴사', leaveDate: '2025-01-10' }),
  ],
  attendance: [attend('1', 'a', '2026-11-02', '지각'), attend('2', 'x', '2026-12-02', '지각')],
  leaves: [annual('1', 'b', '2026-12-07', '2026-12-09', 3)],
}
const ids = (options) => monthlyStatus(state, { month: '2026-12', today: TODAY, ...options }).map((r) => r.employee.id)

describe('월별 현황과 연차를 한 줄로', () => {
  it('근태는 월별 집계, 연차는 연차 계산과 같은 값이다', () => {
    const rows = monthlyStatus(state, { month: '2026-12', today: TODAY })
    expect(rows.map((r) => r.counts)).toEqual(monthlySummary(state, { month: '2026-12', asOf: TODAY }).map((r) => r.counts))
    expect(rows[1].leave).toEqual(annualLeaveBalance(state, 'b', TODAY))
  })
  it('달을 바꿔도 연차는 오늘 기준이다', () => {
    const leaveOf = (month) => monthlyStatus(state, { month, today: TODAY }).find((r) => r.employee.id === 'b').leave
    expect(leaveOf('2026-03')).toEqual(leaveOf('2026-12'))
  })
  it('그달 기록이 있는 퇴사자는 나오지만 연차는 비워 둔다', () => {
    expect(ids()).toEqual(['a', 'b', 'x'])
    expect(monthlyStatus(state, { month: '2026-12', today: TODAY })[2].leave).toBeNull()
  })
  it('부서와 기록 있는 직원만으로 거른다', () => {
    expect(ids({ deptId: 'd1' })).toEqual(['a', 'x'])
    expect(ids({ onlyRecorded: true })).toEqual(['b', 'x'])
  })
  it('잔여가 적은 순이면 퇴사자는 맨 아래다', () => {
    expect(ids({ sort: 'remaining' })).toEqual(['b', 'a', 'x'])
  })
})

describe('연차 기간이 끝날 때까지 남은 날', () => {
  it('오늘부터 끝나는 날까지 세고, 마지막 날은 오늘까지라고 적는다', () => {
    expect(periodLeftText('2027-02-23', TODAY)).toBe('60일 남음')
    expect(periodLeftText('2026-12-26', TODAY)).toBe('1일 남음')
    expect(periodLeftText(TODAY, TODAY)).toBe('오늘까지')
  })
})
