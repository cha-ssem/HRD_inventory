// 월간 인사 보고서 (Step 5). 모두 기록에서 계산하고 저장하지 않는다. 평가 점수와 개인별 휴가는 넣지 않는다.
import { toCsv } from './csv.js'
import { addDays, isValidDate, monthOf, rangesOverlap, weekdaysBetween, yearOf } from './dates.js'
import { EMPLOYMENT_TYPES } from './employees.js'
import { percent } from './mandatoryLedger.js'
import { mandatoryStatus } from './mandatory.js'
import { departmentName } from './organization.js'

const monthEndOf = (first) => addDays(`${monthOf(addDays(first, 31))}-01`, -1)

// 퇴사일이 그날이거나 앞이면 그날 인원에서 뺀다 (전월 인원 + 입사 - 퇴사 = 월말 인원)
const employedOn = (state, date) => state.employees.filter((e) => e.hireDate <= date && !(e.leaveDate && e.leaveDate <= date))

const countBy = (names, people, keyOf) => names
  .map((name) => ({ name, count: people.filter((e) => keyOf(e) === name).length }))
  .filter((row) => row.count > 0)

const headcountOf = (state, first, asOf) => {
  const people = employedOn(state, asOf)
  const previous = employedOn(state, addDays(first, -1)).length
  return {
    total: people.length, previous, change: people.length - previous,
    byDept: countBy(state.departments.map((d) => d.name), people, (e) => departmentName(state, e.deptId)),
    byType: countBy(EMPLOYMENT_TYPES, people, (e) => e.employmentType),
  }
}

// 그달 말까지의 기록과 그때 재직한 직원으로 의무교육 이수율을 계산한다
const mandatoryOf = (state, asOf) => {
  const then = {
    ...state,
    employees: employedOn(state, asOf).map((e) => ({ ...e, status: '재직' })),
    enrollments: state.enrollments.filter((r) => r.date <= asOf),
  }
  return mandatoryStatus(then, yearOf(asOf)).map(({ course, targets, incomplete }) => {
    const done = targets.length - incomplete.length
    return { title: course.title, targets: targets.length, done, rate: percent(done, targets.length) }
  })
}

const sumHours = (records) => records.reduce((sum, r) => sum + r.hours, 0)
const peopleIn = (records) => new Set(records.map((r) => r.employeeId)).size

const trainingOf = (state, inPeriod, asOf) => {
  const records = state.enrollments.filter((r) => !r.cancelled && r.completed && inPeriod(r.date))
  const byCourse = state.courses
    .map((course) => ({ title: course.title, mine: records.filter((r) => r.courseId === course.id) }))
    .filter(({ mine }) => mine.length > 0)
    .map(({ title, mine }) => ({ title, people: peopleIn(mine), hours: sumHours(mine) }))
  return { records: records.length, people: peopleIn(records), hours: sumHours(records), byCourse, mandatory: mandatoryOf(state, asOf) }
}

const attendanceOf = (state, inPeriod) => {
  const deptOf = new Map(state.employees.map((e) => [e.id, e.deptId]))
  const records = state.attendance.filter((r) => !r.cancelled && inPeriod(r.date))
  return state.departments.map((dept) => {
    const count = (type) => records.filter((r) => r.type === type && deptOf.get(r.employeeId) === dept.id).length
    return { name: dept.name, late: count('지각'), early: count('조퇴'), absent: count('결근'), active: dept.active }
  }).filter((row) => row.active || row.late + row.early + row.absent > 0).map(({ active, ...row }) => row)
}

const later = (a, b) => (a > b ? a : b)
const earlier = (a, b) => (a < b ? a : b)

// 달을 넘긴 휴가는 그달에 쓴 평일만 센다
const leavesOf = (state, first, asOf) => state.leaveTypes.map((type) => {
  const days = state.leaves
    .filter((r) => !r.cancelled && r.leaveTypeId === type.id && rangesOverlap([r.startDate, r.endDate], [first, asOf]))
    .reduce((sum, r) => sum + (type.unit === 'half' ? r.days : weekdaysBetween(later(r.startDate, first), earlier(r.endDate, asOf))), 0)
  return { name: type.name, days }
}).filter((row) => row.days > 0)

// month: 'YYYY-MM'. 이번 달은 오늘까지, 지난달은 말일까지 센다. 다음 달은 만들지 않는다
export const monthlyReport = (state, { month, today }) => {
  const first = `${month}-01`
  if (!isValidDate(first) || first > today) return null
  const monthEnd = monthEndOf(first)
  const asOf = earlier(monthEnd, today)
  const inPeriod = (date) => Boolean(date) && date >= first && date <= asOf
  const byDate = (key) => (a, b) => a[key].localeCompare(b[key]) || a.empNo.localeCompare(b.empNo)
  return {
    month, asOf, partial: asOf < monthEnd,
    headcount: headcountOf(state, first, asOf),
    joined: state.employees.filter((e) => inPeriod(e.hireDate)).toSorted(byDate('hireDate')),
    left: state.employees.filter((e) => inPeriod(e.leaveDate)).toSorted(byDate('leaveDate')),
    training: trainingOf(state, inPeriod, asOf),
    attendance: attendanceOf(state, inPeriod),
    leaves: leavesOf(state, first, asOf),
  }
}

export const monthlyReportCsv = (state, options) => {
  const r = monthlyReport(state, options)
  if (!r) return toCsv([['구분', '항목', '값']])
  const person = (e, date) => `${date} ${departmentName(state, e.deptId)} ${e.name} ${e.rank}`
  return toCsv([
    ['구분', '항목', '값'],
    ['기준', '연월', r.month], ['기준', '기준일', r.asOf],
    ['인원', '재직 인원', r.headcount.total], ['인원', '전월 말 인원', r.headcount.previous], ['인원', '증감', r.headcount.change],
    ...r.headcount.byDept.map((d) => ['부서별 인원', d.name, d.count]),
    ...r.headcount.byType.map((d) => ['고용 형태별 인원', d.name, d.count]),
    ...r.joined.map((e) => ['입사', e.empNo, person(e, e.hireDate)]),
    ...r.left.map((e) => ['퇴사', e.empNo, person(e, e.leaveDate)]),
    ['교육', '건수', r.training.records], ['교육', '인원', r.training.people], ['교육', '시간', r.training.hours],
    ...r.training.byCourse.map((c) => ['과정별 이수 인원', c.title, c.people]),
    ...r.training.mandatory.map((c) => ['의무교육 이수율(%)', c.title, c.rate ?? '']),
    ...r.attendance.flatMap((d) => [['지각', d.name, d.late], ['조퇴', d.name, d.early], ['결근', d.name, d.absent]]),
    ...r.leaves.map((l) => ['휴가 사용 일수', l.name, l.days]),
  ])
}
