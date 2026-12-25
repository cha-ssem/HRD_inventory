// 부서 현황 첫 화면: 부서끼리 비교. 계산 기준은 departmentStatus.js와 같다
import { recentMonths, yearOf } from './dates.js'
import { attendanceIn, companyTotal, coursesOf, departmentOverview, MONTHS_SHOWN } from './departmentStatus.js'
import { mandatoryStatus } from './mandatory.js'

// 이수율이 가장 낮은 부서. 모두 같거나 견줄 부서가 없으면 고르지 않는다
export const lowestRateIds = (rows) => {
  const rated = rows.filter((r) => r.mandatory.rate !== null)
  const rates = rated.map((r) => r.mandatory.rate)
  const lowest = Math.min(...rates)
  return new Set(rates).size > 1 ? rated.filter((r) => r.mandatory.rate === lowest).map((r) => r.dept.id) : []
}

// 과정이 여러 개 남아도 한 사람은 한 번만 센다
const peopleMissing = (courses) => {
  const all = courses.flatMap((c) => c.incomplete)
  const names = new Map(all.map((e) => [e.id, e.name]))
  return [...names].map(([id, name]) => ({ id, name, courses: all.filter((e) => e.id === id).length }))
}

export const departmentComparison = (state, today) => {
  const rows = departmentOverview(state, today)
  const status = mandatoryStatus(state, yearOf(today))
  const months = recentMonths(today, MONTHS_SHOWN).toReversed()
  const sumIn = (deptId, month) => Object.values(attendanceIn(state, deptId, month, today)).reduce((a, b) => a + b, 0)
  return {
    rows,
    total: companyTotal(rows),
    lowest: lowestRateIds(rows),
    missing: rows
      .map(({ dept }) => ({ dept, people: peopleMissing(coursesOf(status, dept.id)) }))
      .filter((r) => r.people.length > 0)
      .toSorted((a, b) => b.people.length - a.people.length),
    months,
    trend: rows.map(({ dept }) => ({ dept, counts: months.map((month) => sumIn(dept.id, month)) })),
  }
}
