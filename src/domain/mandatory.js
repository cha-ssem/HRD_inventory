import { completedEnrollments } from './enrollments.js'
import { isEmployed } from './employees.js'

// 그해 점검 대상: 퇴사하지 않았고 그해 말까지 입사한 직원 중 대상 부서(비어 있으면 전체)
const targetsOf = (state, course, year) =>
  state.employees.filter((emp) =>
    isEmployed(emp)
    && emp.hireDate <= `${year}-12-31`
    && (course.targetDeptIds.length === 0 || course.targetDeptIds.includes(emp.deptId)))

const hoursByEmployee = (records, courseId) =>
  records
    .filter((r) => r.courseId === courseId)
    .reduce((acc, r) => ({ ...acc, [r.employeeId]: (acc[r.employeeId] ?? 0) + r.hours }), {})

export const mandatoryStatus = (state, year) => {
  const records = completedEnrollments(state.enrollments, year)
  return state.courses
    .filter((course) => course.mandatory && course.active)
    .map((course) => {
      const targets = targetsOf(state, course, year)
      const hours = hoursByEmployee(records, course.id)
      const incomplete = targets.filter((emp) => (hours[emp.id] ?? 0) < course.requiredHours)
      return { course, targets, incomplete }
    })
}

export const incompleteEmployeeIds = (state, year) => {
  const ids = mandatoryStatus(state, year).flatMap((row) => row.incomplete.map((emp) => emp.id))
  return [...new Set(ids)]
}
