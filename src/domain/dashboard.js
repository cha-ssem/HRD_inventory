import { monthOf, yearOf } from './dates.js'
import { isEmployed } from './employees.js'
import { trainingHours } from './enrollments.js'
import { incompleteEmployeeIds } from './mandatory.js'

export const dashboardStats = (state, today) => {
  const month = monthOf(today)
  const year = yearOf(today)
  const employed = state.employees.filter(isEmployed)
  const onLeave = new Set(
    state.leaves.filter((r) => !r.cancelled && r.startDate <= today && today <= r.endDate).map((r) => r.employeeId),
  )
  return {
    headcount: employed.length,
    hiredThisMonth: state.employees.filter((e) => monthOf(e.hireDate) === month).length,
    leftThisMonth: state.employees.filter((e) => e.leaveDate && monthOf(e.leaveDate) === month).length,
    onLeaveToday: onLeave.size,
    mandatoryIncomplete: incompleteEmployeeIds(state, year).length,
    year,
  }
}

// 사용 중인 부서만. 1인당 시간은 소수 첫째 자리까지
export const departmentTable = (state, year) =>
  state.departments
    .filter((dept) => dept.active)
    .map((dept) => {
      const members = state.employees.filter((e) => e.deptId === dept.id && isEmployed(e)).map((e) => e.id)
      const hours = members.length ? trainingHours(state.enrollments, { year, employeeIds: members }) : 0
      const perPerson = members.length ? Math.round((hours / members.length) * 10) / 10 : 0
      return { dept, headcount: members.length, hours, perPerson }
    })
