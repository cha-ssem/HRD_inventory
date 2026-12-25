import { recordAttendance } from '../domain/attendance.js'
import { addCourse, updateCourse } from '../domain/courses.js'
import { addDays, addYears, mondayOf, weekdaysBetween, yearOf } from '../domain/dates.js'
import { createEmptyState } from '../domain/defaults.js'
import { updateCompany } from '../domain/company.js'
import { cancelIssuance, createIssuance } from '../domain/issuances.js'
import { addEmployee, retireEmployee, updateEmployee } from '../domain/employees.js'
import { recordEnrollments } from '../domain/enrollments.js'
import { recordLeave } from '../domain/leave.js'
import { addDepartment } from '../domain/organization.js'
import { addCompetency, addCycle, closeCycle, competenciesFor, saveScore } from '../domain/reviews.js'
import {
  ATTENDANCE_SAMPLE_TYPES, FAMILY_NAMES, GIVEN_NAMES, SAMPLE_COMPETENCIES, SAMPLE_COURSE_COMPETENCIES, SAMPLE_COURSE_PERIODS, SAMPLE_COURSES, SAMPLE_DEPARTMENTS, SAMPLE_UPCOMING_LEAVES,
} from './sampleCatalog.js'

// 항상 같은 샘플이 나오도록 씨앗값을 고정한 난수
const seeded = (seed) => {
  const box = { s: seed }
  return () => {
    box.s = (box.s * 1103515245 + 12345) % 2147483648
    return box.s / 2147483648
  }
}

const sampleCtx = (today) => {
  const box = { n: 0 }
  return { newId: () => { box.n += 1; return `s-${box.n}` }, now: () => `${today}T00:00:00.000Z` }
}

// 성공해야 하는 단계. 실패하면 샘플 정의가 틀린 것이므로 바로 알린다.
const must = (result) => {
  if (!result.ok) throw new Error(`샘플 데이터를 만들지 못했습니다: ${result.error}`)
  return result.state
}

const RANKS = ['사원', '사원', '사원', '주임', '대리', '대리', '과장', '차장', '부장']

const buildEmployees = (state, today, rand, ctx) => {
  const depts = state.departments
  const people = Array.from({ length: 30 }, (_, i) => {
    const deptIndex = i % depts.length
    const jobs = SAMPLE_DEPARTMENTS[deptIndex].jobs
    const rank = i < 5 ? RANKS[6 + (i % 3)] : RANKS[Math.floor(rand() * 6)]
    const hire = i === 29 ? addDays(today, -10) : addDays(addYears(today, -(1 + Math.floor(rand() * 14))), -Math.floor(rand() * 300))
    return {
      empNo: `HR-${String(1001 + i)}`,
      name: FAMILY_NAMES[i % FAMILY_NAMES.length] + GIVEN_NAMES[i],
      deptId: depts[deptIndex].id,
      rank,
      job: jobs[i % jobs.length],
      hireDate: hire < addDays(today, -1) || i === 29 ? hire : addDays(today, -40),
      employmentType: i % 9 === 8 ? '계약직' : '정규직',
      companyEmail: `hr${1001 + i}@example.com`,
      personalEmail: i % 5 === 2 ? `person${i}@example.net` : '',
    }
  })
  const added = people.reduce((s, p) => must(addEmployee(s, p, ctx)), state)
  const ids = added.employees.map((e) => e.id)
  const onLeave = must(updateEmployee(added, ids[7], { ...added.employees[7], status: '휴직' }, ctx))
  const retired = must(retireEmployee(onLeave, ids[12], addDays(today, -3), ctx))
  return must(retireEmployee(retired, ids[21], addDays(today, -95), ctx))
}

const buildCourses = (state, ctx) => SAMPLE_COURSES.reduce((s, c) => {
  const targetDeptIds = c.depts.map((name) => s.departments.find((d) => d.name === name).id)
  return must(addCourse(s, { ...c, hours: String(c.hours), requiredHours: String(c.requiredHours ?? ''), mandatory: Boolean(c.mandatory), targetDeptIds }, ctx))
}, state)

const firstWeekday = (date) => (weekdaysBetween(date, date) ? date : firstWeekday(addDays(date, 1)))

const buildTraining = (state, today, rand, ctx) => {
  const year = yearOf(today)
  const active = state.employees.filter((e) => e.status !== '퇴사')
  return state.courses.reduce((s, course, i) => {
    const pool = active.filter((e) => course.targetDeptIds.length === 0 || course.targetDeptIds.includes(e.deptId))
    const share = course.mandatory ? 0.85 : 0.25
    const chosen = pool.filter((e) => e.hireDate < `${year}-03-01` && rand() < share).map((e) => e.id)
    if (chosen.length === 0) return s
    const date = firstWeekday(`${year}-${String(3 + (i % 9)).padStart(2, '0')}-1${i % 9}`)
    const first = must(recordEnrollments(s, { courseId: course.id, employeeIds: chosen, date, completed: true, hours: '' }, ctx))
    if (course.requiredHours <= course.hours) return first
    return must(recordEnrollments(first, { courseId: course.id, employeeIds: chosen.slice(0, -2), date: addDays(date, 28), completed: true, hours: '' }, ctx))
  }, state)
}

const recentWeekdays = (today, count, rand) =>
  Array.from({ length: count }, () => firstWeekday(addDays(today, -1 - Math.floor(rand() * 85))))

const buildAttendance = (state, today, rand, ctx) => {
  const active = state.employees.filter((e) => e.status === '재직')
  return recentWeekdays(today, 45, rand).reduce((s, date, i) => {
    const emp = active[Math.floor(rand() * active.length)]
    const result = recordAttendance(s, { employeeId: emp.id, date, type: ATTENDANCE_SAMPLE_TYPES[i % ATTENDANCE_SAMPLE_TYPES.length], note: '' }, ctx)
    return result.ok ? result.state : s
  }, state)
}

const buildLeaves = (state, today, rand, ctx) => {
  const active = state.employees.filter((e) => e.status === '재직')
  const past = recentWeekdays(today, 30, rand).reduce((s, date, i) => {
    const emp = active[Math.floor(rand() * active.length)]
    const type = ['annual', 'annual', 'half-am', 'half-pm', 'sick'][i % 5]
    const end = type === 'annual' && i % 3 === 0 ? addDays(date, 1) : date
    const result = recordLeave(s, { employeeId: emp.id, leaveTypeId: type, startDate: date, endDate: end, note: '' }, ctx)
    return result.ok ? result.state : s
  }, state)
  const todayLeave = (s, emp) => {
    const result = recordLeave(s, { employeeId: emp.id, leaveTypeId: 'annual', startDate: today, endDate: today, note: '' }, ctx)
    return result.ok ? result.state : s
  }
  const now = weekdaysBetween(today, today) ? [active[2], active[9]].reduce(todayLeave, past) : past
  return SAMPLE_UPCOMING_LEAVES.reduce((s, [weeks, weekday, days, index]) => {
    const startDate = addDays(mondayOf(today), weeks * 7 + weekday)
    const result = recordLeave(s, { employeeId: active[index].id, leaveTypeId: 'annual', startDate, endDate: addDays(startDate, days - 1), note: '' }, ctx)
    return result.ok ? result.state : s
  }, now)
}

const scoreAll = (state, cycleId, people, rand, ctx) => people.reduce((s, emp) =>
  competenciesFor(s, emp).reduce((acc, comp) => {
    const score = String(2 + Math.floor(rand() * 4))
    return must(saveScore(acc, { cycleId, employeeId: emp.id, competencyId: comp.id, score, comment: '' }, ctx))
  }, s), state)

// 전후 비교를 볼 수 있게 지난해 하반기 회차를 더한다. 상반기 점수에서 조금씩만 다르게 하고,
// 난수를 따로 써서 다른 샘플 값은 바뀌지 않는다
const PAST_SHIFT = [-1, -1, 0, 0, 1]
const scorePast = (state, pastId, nextId, hiredBefore, ctx) => {
  const rand = seeded(20251231)
  const joined = new Set(state.employees.filter((e) => e.hireDate < hiredBefore).map((e) => e.id))
  return state.reviews.filter((r) => r.cycleId === nextId && joined.has(r.employeeId)).reduce((s, r) => {
    const score = Math.min(5, Math.max(1, r.score + PAST_SHIFT[Math.floor(rand() * PAST_SHIFT.length)]))
    return must(saveScore(s, { cycleId: pastId, employeeId: r.employeeId, competencyId: r.competencyId, score: String(score), comment: '' }, ctx))
  }, state)
}

const buildReviews = (state, today, rand, ctx) => {
  const year = yearOf(today)
  const withComps = SAMPLE_COMPETENCIES.reduce((s, c) => must(addCompetency(s, { ...c, scaleMax: '5' }, ctx)), state)
  const past = addCycle(withComps, { name: `${year - 1} 하반기`, startDate: `${year - 1}-12-01`, endDate: `${year - 1}-12-31` }, ctx)
  const first = addCycle(must(past), { name: `${year} 상반기`, startDate: `${year}-06-01`, endDate: `${year}-06-30` }, ctx)
  const second = addCycle(must(first), { name: `${year} 하반기`, startDate: `${year}-12-01`, endDate: `${year}-12-31` }, ctx)
  const [h0, h1, h2] = second.state.cycles
  const people = second.state.employees.filter((e) => e.status !== '퇴사' && e.hireDate < `${year}-06-01`)
  const scored = scoreAll(second.state, h1.id, people, rand, ctx)
  const withPast = must(closeCycle(scorePast(scored, h0.id, h1.id, h0.startDate, ctx), h0.id, ctx))
  const closed = must(closeCycle(withPast, h1.id, ctx))
  return scoreAll(closed, h2.id, people.slice(0, 12), rand, ctx)
}

const linkCourses = (state, ctx) => state.courses.reduce((s, course) => {
  const names = SAMPLE_COURSE_COMPETENCIES[course.title] ?? []
  const competencyIds = s.competencies.filter((c) => names.includes(c.name)).map((c) => c.id)
  return competencyIds.length ? must(updateCourse(s, course.id, { ...course, competencyIds }, ctx)) : s
}, state)

const scheduleCourses = (state, today, ctx) => state.courses.reduce((s, course) => {
  const period = SAMPLE_COURSE_PERIODS[course.title]
  if (!period) return s
  const base = period.week ? mondayOf(today) : today
  return must(updateCourse(s, course.id, { ...course, startDate: addDays(base, period.start), endDate: addDays(base, period.end) }, ctx))
}, state)

// [직원 순번, 증명서, 넣을 항목, 용도, 제출처]. 순번 12는 퇴사한 직원이다
const SAMPLE_ISSUES = [
  [0, '재직증명서', ['dept', 'rank'], '금융기관 제출용', '가상은행'],
  [12, '경력증명서', ['dept', 'rank', 'job'], '이직 회사 제출용', ''],
  [3, '재직증명서', ['dept', 'rank'], '관공서 제출용', ''],
]
const buildIssuances = (state, today, ctx) => {
  const company = { name: '가상제조 주식회사(예시)', ceo: '홍길동', address: '가상시 예시구 샘플로 1', phone: '000-0000-0000', industry: '제조업' }
  const issued = SAMPLE_ISSUES.reduce((s, [index, type, items, purpose, submitTo]) =>
    must(createIssuance(s, { employeeId: s.employees[index].id, type, items, purpose, submitTo }, today, ctx)), must(updateCompany(state, company, ctx)))
  return must(cancelIssuance(issued, issued.issuances[2].id, ctx))
}

export const buildSampleState = (today) => {
  const ctx = sampleCtx(today)
  const rand = seeded(20261224)
  const withDepts = SAMPLE_DEPARTMENTS.reduce((s, d) => must(addDepartment(s, d.name, ctx)), createEmptyState())
  const steps = [
    (s) => buildEmployees(s, today, rand, ctx),
    (s) => buildCourses(s, ctx),
    (s) => buildTraining(s, today, rand, ctx),
    (s) => buildAttendance(s, today, rand, ctx),
    (s) => buildLeaves(s, today, rand, ctx),
    (s) => buildReviews(s, today, rand, ctx),
    (s) => linkCourses(s, ctx),
    (s) => scheduleCourses(s, today, ctx),
    (s) => buildIssuances(s, today, ctx),
  ]
  return steps.reduce((s, stepFn) => stepFn(s), withDepts)
}
