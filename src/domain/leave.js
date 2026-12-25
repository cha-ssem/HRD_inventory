import { toNumber } from './courses.js'
import {
  addDays, addYears, fullMonthsBetween, fullYearsBetween, isValidDate, rangesOverlap, weekdaysBetween,
} from './dates.js'
import { isEmployed } from './employees.js'
import { cancelRecord } from './enrollments.js'
import { isActiveLeaveType } from './leaveTypes.js'
import { clean, fail, ok } from './result.js'

export const MAX_LEAVE_DAYS = 90

export const findLeaveType = (state, id) => state.leaveTypes.find((type) => type.id === id)

// 연차 기간: 입사일 기준. 1년 미만은 입사일부터 1년, 1년 이상은 최근 입사 기념일부터 1년
export const annualLeaveGrant = (hireDate, asOf, rule) => {
  if (asOf < hireDate) return { granted: 0, periodStart: hireDate, periodEnd: addDays(addYears(hireDate, 1), -1) }
  const years = fullYearsBetween(hireDate, asOf)
  const periodStart = addYears(hireDate, years)
  const periodEnd = addDays(addYears(hireDate, years + 1), -1)
  if (years < 1) {
    const granted = rule.firstYearMonthly ? Math.min(11, fullMonthsBetween(hireDate, asOf)) : 0
    return { granted, periodStart, periodEnd }
  }
  const granted = Math.min(rule.max, rule.base + Math.floor((years - 1) / rule.addEveryYears))
  return { granted, periodStart, periodEnd }
}

const validateEntry = (state, entry, emp, type) => {
  if (!emp) return '직원을 선택해 주세요.'
  if (!isEmployed(emp)) return '퇴사한 직원에게는 기록할 수 없습니다.'
  if (!type) return '휴가 종류를 선택해 주세요.'
  if (!isActiveLeaveType(type)) return '사용 중지한 휴가 종류입니다.'
  if (!isValidDate(entry.startDate) || !isValidDate(entry.endDate)) return '시작일과 종료일을 올바르게 입력해 주세요.'
  if (entry.endDate < entry.startDate) return '종료일은 시작일 이후여야 합니다.'
  if (type.unit === 'half' && entry.startDate !== entry.endDate) return '반차는 하루만 선택할 수 있습니다.'
  if (entry.startDate < emp.hireDate) return `입사일(${emp.hireDate}) 이전 날짜에는 기록할 수 없습니다.`
  if (entry.endDate > addDays(entry.startDate, MAX_LEAVE_DAYS - 1)) return `휴가는 한 번에 ${MAX_LEAVE_DAYS}일까지 입력할 수 있습니다. 나눠서 입력해 주세요.`
  if (weekdaysBetween(entry.startDate, entry.endDate) === 0) return '선택한 기간에 평일이 없습니다.'
  return ''
}

// 같은 날 서로 다른 반차(오전·오후)는 함께 쓸 수 있다
const conflicts = (state, entry, type) =>
  state.leaves.some((r) => {
    if (r.cancelled || r.employeeId !== entry.employeeId) return false
    if (!rangesOverlap([r.startDate, r.endDate], [entry.startDate, entry.endDate])) return false
    const other = findLeaveType(state, r.leaveTypeId)
    return !(type.unit === 'half' && other?.unit === 'half' && other.id !== type.id)
  })

const later = (a, b) => (a > b ? a : b)
const earlier = (a, b) => (a < b ? a : b)

// 휴가 한 건이 start~end 사이에 쓴 일수. 기간을 넘긴 휴가는 그 안의 평일만 센다
export const leaveDaysWithin = (state, record, start, end) => {
  if (record.cancelled || !rangesOverlap([record.startDate, record.endDate], [start, end])) return 0
  if (findLeaveType(state, record.leaveTypeId)?.unit === 'half') return record.days
  return weekdaysBetween(later(record.startDate, start), earlier(record.endDate, end))
}

export const recordLeave = (state, entry, ctx) => {
  const emp = state.employees.find((e) => e.id === entry.employeeId)
  const type = findLeaveType(state, entry.leaveTypeId)
  const error = validateEntry(state, entry, emp, type)
  if (error) return fail(error)
  if (conflicts(state, entry, type)) return fail('같은 기간에 이미 휴가 기록이 있습니다.')
  const weekdays = weekdaysBetween(entry.startDate, entry.endDate)
  const record = {
    id: ctx.newId(), employeeId: emp.id, leaveTypeId: type.id, startDate: entry.startDate, endDate: entry.endDate,
    days: type.unit === 'half' ? 0.5 : weekdays, note: clean(entry.note), cancelled: false, createdAt: ctx.now(), updatedAt: ctx.now(),
  }
  return ok({ ...state, leaves: [...state.leaves, record] }, record)
}

export const cancelLeave = (state, id, ctx) => {
  const result = cancelRecord(state.leaves, id, ctx)
  return result.ok ? ok({ ...state, leaves: result.state }) : result
}

export const annualLeaveBalance = (state, employeeId, asOf) => {
  const emp = state.employees.find((e) => e.id === employeeId)
  if (!emp) return null
  const { granted, periodStart, periodEnd } = annualLeaveGrant(emp.hireDate, asOf, state.settings.annualLeaveRule)
  const deducting = new Set(state.leaveTypes.filter((t) => t.deductsAnnual).map((t) => t.id))
  const used = state.leaves
    .filter((r) => !r.cancelled && r.employeeId === emp.id && deducting.has(r.leaveTypeId))
    .filter((r) => r.startDate >= periodStart && r.startDate <= periodEnd)
    .reduce((sum, r) => sum + r.days, 0)
  return { granted, used, remaining: granted - used, periodStart, periodEnd }
}

export const updateAnnualRule = (state, input, ctx) => {
  const base = toNumber(input.base)
  const addEveryYears = toNumber(input.addEveryYears)
  const max = toNumber(input.max)
  if (!(Number.isInteger(base) && base >= 1 && base <= 30)) return fail('기본 일수는 1~30 사이로 입력해 주세요.')
  if (!(Number.isInteger(addEveryYears) && addEveryYears >= 1 && addEveryYears <= 10)) return fail('가산 주기는 1~10년 사이로 입력해 주세요.')
  if (!(Number.isInteger(max) && max >= base && max <= 60)) return fail('최대 일수는 기본 일수 이상, 60 이하로 입력해 주세요.')
  const annualLeaveRule = { firstYearMonthly: Boolean(input.firstYearMonthly), base, addEveryYears, max }
  return ok({ ...state, settings: { ...state.settings, annualLeaveRule, updatedAt: ctx.now() } })
}
