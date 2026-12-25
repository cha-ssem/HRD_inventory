// 직원마다 그달 근태와 남은 연차를 한 줄로 (근태·휴가 → 월별 현황·연차)
import { hasMonthlyRecord, monthlySummary } from './attendance.js'
import { daysBetween } from './dates.js'
import { isEmployed } from './employees.js'
import { annualLeaveBalance } from './leave.js'

// 연차 기간이 이 날수 안에 끝나면 「곧 없어질 연차」로 본다
export const EXPIRING_DAYS = 60

export const periodLeftText = (periodEnd, today) => {
  const days = daysBetween(today, periodEnd)
  return days === 0 ? '오늘까지' : `${days}일 남음`
}

export const issueCount = ({ counts }) => counts.지각 + counts.조퇴 + counts.결근

// 요약 카드마다 해당하는 직원. 카드 숫자와 표가 같은 규칙을 쓴다
const FOCUS = {
  issues: (row) => issueCount(row) > 0,
  leave: ({ counts }) => counts.휴가 > 0,
  over: ({ leave }) => leave !== null && leave.remaining < 0,
  expiring: ({ leave }, today) => leave !== null && leave.remaining > 0 && daysBetween(today, leave.periodEnd) <= EXPIRING_DAYS,
}

export const focusRows = (rows, focus, today) => (FOCUS[focus] ? rows.filter((row) => FOCUS[focus](row, today)) : rows)

// 퇴사자는 연차가 없으므로 맨 아래에 둔다
const byRemaining = (a, b) => (a.leave?.remaining ?? Infinity) - (b.leave?.remaining ?? Infinity) || 0
const byPeriodEnd = (a, b) => a.leave.periodEnd.localeCompare(b.leave.periodEnd)

const ordered = (rows, { sort, focus }) => {
  if (sort === 'remaining') return rows.toSorted(byRemaining)
  return focus === 'expiring' ? rows.toSorted(byPeriodEnd) : rows
}

// 근태는 고른 달, 연차는 늘 오늘 기준
export const monthlyStatus = (state, { month, today, deptId = '', onlyRecorded = false, sort = '', focus = '' }) => {
  const rows = monthlySummary(state, { month, deptId, asOf: today })
    .filter((row) => !onlyRecorded || hasMonthlyRecord(row))
    .map((row) => ({ ...row, leave: isEmployed(row.employee) ? annualLeaveBalance(state, row.employee.id, today) : null }))
  return ordered(focusRows(rows, focus, today), { sort, focus })
}
