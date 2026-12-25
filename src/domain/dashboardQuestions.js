// 대시보드가 답하는 질문 3개 (Step 5). 모두 기록에서 계산하고, 휴가 종류와 평가 점수는 담지 않는다.
import { addDays, daysBetween, mondayOf, rangesOverlap, yearOf } from './dates.js'
import { isEmployed } from './employees.js'
import { mandatoryStatus } from './mandatory.js'
import { departmentName } from './organization.js'

const WEEKS_SHOWN = 8
const MIN_PEAK = 2
const TREND_DAYS = 30
const ALERT_INCREASE = 2
const URGENT_FROM_MONTH = '10'
const TREND_TYPES = ['지각', '결근']

// 재직 중인 직원의 휴가. 날짜와 사람만 남긴다
const leavesBetween = (state, start, end) => {
  const people = new Map(state.employees.filter(isEmployed).map((e) => [e.id, e]))
  return state.leaves
    .filter((r) => !r.cancelled && people.has(r.employeeId) && rangesOverlap([r.startDate, r.endDate], [start, end]))
    .map(({ employeeId, startDate, endDate }) => {
      const { name, deptId } = people.get(employeeId)
      return { id: employeeId, name, dept: departmentName(state, deptId), startDate, endDate }
    })
    .toSorted((a, b) => a.startDate.localeCompare(b.startDate) || a.name.localeCompare(b.name, 'ko'))
}

// 의무교육은 연초에 모두 미이수이므로 10월부터만 주의로 표시한다
export const isMandatoryUrgent = (today) => today.slice(5, 7) >= URGENT_FROM_MONTH

export const todoList = (state, today) => ({
  courses: mandatoryStatus(state, yearOf(today))
    .filter(({ incomplete }) => incomplete.length > 0)
    .map(({ course, incomplete, targets }) => ({ id: course.id, title: course.title, count: incomplete.length, total: targets.length }))
    .toSorted((a, b) => b.count - a.count),
  daysLeft: daysBetween(today, `${yearOf(today)}-12-31`) + 1,
  urgent: isMandatoryUrgent(today),
  leaves: leavesBetween(state, today, addDays(mondayOf(today), 13)),
})

const groupByPerson = (leaves) => [...new Set(leaves.map((r) => r.id))].map((id) => {
  const mine = leaves.filter((r) => r.id === id)
  const { name, dept } = mine[0]
  return { id, name, dept, periods: mine.map(({ startDate, endDate }) => ({ startDate, endDate })) }
})

// 이번 주부터 8주. 평일(월~금)에 하루라도 쉬는 사람을 센다
export const leaveWeeks = (state, today) => {
  const weeks = Array.from({ length: WEEKS_SHOWN }, (_, i) => {
    const start = addDays(mondayOf(today), i * 7)
    const end = addDays(start, 4)
    return { start, end, people: groupByPerson(leavesBetween(state, start, end)) }
  })
  const max = Math.max(...weeks.map((w) => w.people.length))
  return weeks.map((w) => ({ ...w, peak: max >= MIN_PEAK && w.people.length === max }))
}

// 최근 30일(오늘 포함)과 그 전 30일의 지각·결근 건수. 달끼리 비교하면 월초에 늘 줄어 보인다
export const attendanceTrend = (state, today) => {
  const recentStart = addDays(today, 1 - TREND_DAYS)
  const previousStart = addDays(recentStart, -TREND_DAYS)
  const deptOf = new Map(state.employees.map((e) => [e.id, e.deptId]))
  const records = state.attendance.filter((r) => !r.cancelled && TREND_TYPES.includes(r.type) && r.date >= previousStart && r.date <= today)
  return state.departments.filter((d) => d.active).map((dept) => {
    const mine = records.filter((r) => deptOf.get(r.employeeId) === dept.id)
    const recent = mine.filter((r) => r.date >= recentStart).length
    const previous = mine.length - recent
    return { dept, previous, recent, change: recent - previous, alert: recent - previous >= ALERT_INCREASE }
  }).toSorted((a, b) => b.change - a.change || b.recent - a.recent)
}

// 앞의 몇 줄만 보여 주고 나머지는 수만 알려 준다
export const topRows = (rows, limit) => ({ shown: rows.slice(0, limit), hidden: Math.max(0, rows.length - limit) })
