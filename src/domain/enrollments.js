import { findCourse, toNumber } from './courses.js'
import { isValidDate, yearOf } from './dates.js'
import { isEmployed } from './employees.js'
import { clean, fail, ok, replaceById } from './result.js'

const validate = (state, entry, ids) => {
  const course = findCourse(state, entry.courseId)
  if (!course) return '교육과정을 선택해 주세요.'
  if (ids.length === 0) return '직원을 한 명 이상 선택해 주세요.'
  const people = ids.map((id) => state.employees.find((emp) => emp.id === id))
  if (people.some((p) => !p)) return '선택한 직원을 찾을 수 없습니다.'
  const retired = people.filter((p) => !isEmployed(p))
  if (retired.length) return `퇴사한 직원에게는 기록할 수 없습니다: ${retired.map((p) => p.empNo).join(', ')}`
  if (!isValidDate(entry.date)) return '교육일을 올바른 날짜로 입력해 주세요.'
  const early = people.filter((p) => entry.date < p.hireDate)
  if (early.length) return `입사일 이전 교육일입니다: ${early.map((p) => p.empNo).join(', ')}`
  return ''
}

const duplicates = (state, entry, ids) =>
  state.enrollments.filter((r) => !r.cancelled && r.courseId === entry.courseId && r.date === entry.date && ids.includes(r.employeeId))

export const recordEnrollments = (state, entry, ctx) => {
  const ids = [...new Set(entry.employeeIds ?? [])]
  const error = validate(state, entry, ids)
  if (error) return fail(error)
  const rawHours = clean(String(entry.hours ?? ''))
  const hours = rawHours === '' ? findCourse(state, entry.courseId).hours : toNumber(rawHours)
  if (!(hours >= 0 && hours <= 1000)) return fail('이수 시간은 0 이상 1000 이하인 숫자로 입력해 주세요.')
  const dup = duplicates(state, entry, ids)
  if (dup.length) {
    const nos = dup.map((r) => state.employees.find((emp) => emp.id === r.employeeId).empNo)
    return fail(`이미 같은 날 기록이 있는 직원이 있습니다: ${nos.join(', ')}`)
  }
  const at = ctx.now()
  const records = ids.map((employeeId) => ({
    id: ctx.newId(), employeeId, courseId: entry.courseId, date: entry.date, completed: Boolean(entry.completed),
    hours, note: clean(entry.note), cancelled: false, createdAt: at, updatedAt: at,
  }))
  return ok({ ...state, enrollments: [...state.enrollments, ...records] }, records.length)
}

export const cancelRecord = (list, id, ctx) => {
  const target = list.find((r) => r.id === id)
  if (!target) return fail('기록을 찾을 수 없습니다.')
  if (target.cancelled) return fail('이미 취소된 기록입니다.')
  return ok(replaceById(list, id, { cancelled: true, cancelledAt: ctx.now(), updatedAt: ctx.now() }))
}

export const cancelEnrollment = (state, id, ctx) => {
  const result = cancelRecord(state.enrollments, id, ctx)
  return result.ok ? ok({ ...state, enrollments: result.state }) : result
}

export const completedEnrollments = (enrollments, year) =>
  enrollments.filter((r) => !r.cancelled && r.completed && yearOf(r.date) === year)

export const trainingHours = (enrollments, { year, employeeIds } = {}) =>
  completedEnrollments(enrollments, year)
    .filter((r) => !employeeIds || employeeIds.includes(r.employeeId))
    .reduce((sum, r) => sum + r.hours, 0)
