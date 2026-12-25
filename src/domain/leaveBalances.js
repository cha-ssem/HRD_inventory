// 직원별 연차 잔여 목록 (근태·휴가 → 연차 잔여)
import { isEmployed } from './employees.js'
import { annualLeaveBalance } from './leave.js'

export const leaveBalances = (state, asOf, { deptId = '', sort = '' } = {}) => {
  const rows = state.employees
    .filter((e) => isEmployed(e) && (!deptId || e.deptId === deptId))
    .map((emp) => ({ emp, ...annualLeaveBalance(state, emp.id, asOf) }))
  return sort === 'remaining' ? rows.toSorted((a, b) => a.remaining - b.remaining) : rows
}
