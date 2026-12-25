// 월별 현황·연차의 요약 카드. 표와 같은 줄에서 계산한다
import { monthlySummary } from './attendance.js'
import { addDays, monthOf } from './dates.js'
import { focusRows, issueCount, monthlyStatus } from './monthlyStatus.js'

const sum = (rows, pick) => rows.reduce((total, row) => total + pick(row), 0)

// 이번 달은 아직 끝나지 않았으므로 지난달도 같은 날까지만 센다
const issuesBefore = (state, { month, today, deptId }) => {
  const beforeMonth = monthOf(addDays(`${month}-01`, -1))
  const sameDay = month === monthOf(today)
  const limit = `${beforeMonth}-${sameDay ? today.slice(8) : '31'}`
  const until = { ...state, attendance: state.attendance.filter((r) => r.date <= limit) }
  return { before: sum(monthlySummary(until, { month: beforeMonth, deptId }), issueCount), beforeMonth, sameDay }
}

export const statusCards = (state, { month, today, deptId = '' }) => {
  const rows = monthlyStatus(state, { month, today, deptId })
  const [leave, over, expiring] = ['leave', 'over', 'expiring'].map((focus) => focusRows(rows, focus, today))
  return {
    issues: { count: sum(rows, issueCount), ...issuesBefore(state, { month, today, deptId }) },
    leave: { days: sum(leave, (r) => r.counts.휴가), people: leave.length },
    over: { people: over.length },
    expiring: { people: expiring.length, days: sum(expiring, (r) => r.leave.remaining) },
  }
}
