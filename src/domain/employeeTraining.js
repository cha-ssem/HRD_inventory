// 한 직원의 연간 교육 시간(EDU-05)과 올해 못 마친 의무교육
import { completedEnrollments } from './enrollments.js'
import { mandatoryStatus } from './mandatory.js'

const YEARS_SHOWN = 3
const round = (value) => Math.round(value * 10) / 10

const yearRow = (state, employeeId, year) => {
  const mine = completedEnrollments(state.enrollments, year).filter((r) => r.employeeId === employeeId)
  return { year, hours: round(mine.reduce((sum, r) => sum + r.hours, 0)), count: mine.length }
}

const doneHours = (state, employeeId, courseId, year) => round(completedEnrollments(state.enrollments, year)
  .filter((r) => r.employeeId === employeeId && r.courseId === courseId)
  .reduce((sum, r) => sum + r.hours, 0))

export const employeeTraining = (state, employeeId, year) => {
  if (!state.employees.some((e) => e.id === employeeId)) return null
  const years = Array.from({ length: YEARS_SHOWN }, (_, i) => yearRow(state, employeeId, year - i))
  const mandatoryIncomplete = mandatoryStatus(state, year)
    .filter(({ incomplete }) => incomplete.some((emp) => emp.id === employeeId))
    .map(({ course }) => ({
      courseId: course.id, title: course.title, done: doneHours(state, employeeId, course.id, year), required: course.requiredHours,
    }))
  return { years, mandatoryIncomplete }
}
