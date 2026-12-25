// 부서 현황 (Step 5). 모두 지금 소속 기준으로 기록에서 계산한다. 평가 점수와 휴가 종류는 담지 않는다.
import { departmentTable } from './dashboard.js'
import { addDays, monthOf, rangesOverlap, recentMonths, yearOf } from './dates.js'
import { isEmployed } from './employees.js'
import { trainingHours } from './enrollments.js'
import { annualLeaveBalance } from './leave.js'
import { mandatoryStatus } from './mandatory.js'
import { percent } from './mandatoryLedger.js'

export const MONTHS_SHOWN = 6
export const UPCOMING_DAYS = 14

const membersOf = (state, deptId) => state.employees
  .filter((e) => e.deptId === deptId && isEmployed(e))
  .toSorted((a, b) => a.empNo.localeCompare(b.empNo, 'ko', { numeric: true }))

const leavesBetween = (state, memberIds, start, end) => state.leaves
  .filter((r) => !r.cancelled && memberIds.has(r.employeeId) && rangesOverlap([r.startDate, r.endDate], [start, end]))

// 퇴사한 사람의 그달 근태도 센다 (월간 보고서와 같은 기준)
export const attendanceIn = (state, deptId, month, today) => {
  const ids = new Set(state.employees.filter((e) => e.deptId === deptId).map((e) => e.id))
  const records = state.attendance.filter((r) => !r.cancelled && ids.has(r.employeeId) && monthOf(r.date) === month && r.date <= today)
  const count = (type) => records.filter((r) => r.type === type).length
  return { late: count('지각'), early: count('조퇴'), absent: count('결근') }
}

// 의무교육 점검 화면의 결과에서 이 부서 사람만 남긴다
export const coursesOf = (status, deptId) => status
  .map(({ course, targets, incomplete }) => ({
    title: course.title,
    targets: targets.filter((e) => e.deptId === deptId).length,
    incomplete: incomplete.filter((e) => e.deptId === deptId).map(({ id, name }) => ({ id, name })),
  }))
  .filter((row) => row.targets > 0)
  .map((row) => ({ ...row, done: row.targets - row.incomplete.length, rate: percent(row.targets - row.incomplete.length, row.targets) }))

const mandatoryTotal = (courses) => {
  const targets = courses.reduce((sum, c) => sum + c.targets, 0)
  const done = courses.reduce((sum, c) => sum + c.done, 0)
  return { targets, done, rate: percent(done, targets) }
}

export const departmentOverview = (state, today) => {
  const status = mandatoryStatus(state, yearOf(today))
  return departmentTable(state, yearOf(today)).map((row) => {
    const members = membersOf(state, row.dept.id)
    const onLeave = leavesBetween(state, new Set(members.map((e) => e.id)), today, today)
    return {
      ...row,
      suspended: members.filter((e) => e.status === '휴직').length,
      leaveToday: new Set(onLeave.map((r) => r.employeeId)).size,
      mandatory: mandatoryTotal(coursesOf(status, row.dept.id)),
      attendance: attendanceIn(state, row.dept.id, monthOf(today), today),
    }
  })
}

// 회사 전체 값. 부서 비율의 평균이 아니라 인원과 시간을 더해 다시 계산한다
export const companyTotal = (rows) => {
  const sum = (pick) => rows.reduce((total, row) => total + pick(row), 0)
  const headcount = sum((r) => r.headcount)
  const done = sum((r) => r.mandatory.done)
  const targets = sum((r) => r.mandatory.targets)
  return {
    headcount,
    suspended: sum((r) => r.suspended),
    leaveToday: sum((r) => r.leaveToday),
    perPerson: headcount ? Math.round((sum((r) => r.hours) / headcount) * 10) / 10 : 0,
    mandatory: { done, targets, rate: percent(done, targets) },
  }
}

const upcomingOf = (state, members, today) => {
  const names = new Map(members.map((e) => [e.id, e.name]))
  return leavesBetween(state, names, today, addDays(today, UPCOMING_DAYS - 1))
    .map(({ employeeId, startDate, endDate }) => ({ employeeId, name: names.get(employeeId), startDate, endDate }))
    .toSorted((a, b) => a.startDate.localeCompare(b.startDate) || a.name.localeCompare(b.name, 'ko'))
}

export const departmentDetail = (state, deptId, today) => {
  const rows = departmentOverview(state, today)
  const summary = rows.find((row) => row.dept.id === deptId)
  if (!summary) return null
  const year = yearOf(today)
  const members = membersOf(state, deptId)
  const courses = coursesOf(mandatoryStatus(state, year), deptId)
  return {
    summary,
    total: companyTotal(rows),
    courses,
    members: members.map((employee) => ({
      employee,
      hours: trainingHours(state.enrollments, { year, employeeIds: [employee.id] }),
      remainingCourses: courses.filter((c) => c.incomplete.some((e) => e.id === employee.id)).map((c) => c.title),
      leaveRemaining: annualLeaveBalance(state, employee.id, today).remaining,
    })),
    attendanceMonths: recentMonths(today, MONTHS_SHOWN).map((month) => ({ month, ...attendanceIn(state, deptId, month, today) })),
    upcoming: upcomingOf(state, members, today),
  }
}
