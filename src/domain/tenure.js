// 근속·퇴사 분석 (Step 6-2). 기록에서 계산하고 개인 이름은 담지 않는다. 퇴사 사유는 기록이 없어 다루지 않는다.
import { toCsv } from './csv.js'
import { fullMonthsBetween, fullYearsBetween, yearOf } from './dates.js'
import { employedOn } from './employees.js'
import { percent } from './mandatoryLedger.js'

const YEARS_SHOWN = 3
// [이름, 이 햇수부터, 이 햇수 전까지]
const BANDS = [['1년 미만', 0, 1], ['1~3년', 1, 3], ['3~5년', 3, 5], ['5~10년', 5, 10], ['10년 이상', 10, Infinity]]

const bandsOf = (years) => BANDS.map(([label, from, to]) => {
  const count = years.filter((y) => y >= from && y < to).length
  return { label, count, share: percent(count, years.length) }
})

const leftBetween = (state, start, end) => state.employees.filter((e) => e.leaveDate && e.leaveDate >= start && e.leaveDate <= end)

// 퇴사율 = 그해 퇴사 인원 / 연초·연말 인원의 평균. 올해는 오늘까지
const yearRow = (state, year, today) => {
  const yearEnd = `${year}-12-31`
  const asOf = yearEnd < today ? yearEnd : today
  const start = employedOn(state, `${year - 1}-12-31`).length
  const end = employedOn(state, asOf).length
  const left = leftBetween(state, `${year}-01-01`, asOf).length
  return { year, start, end, left, rate: percent(left, (start + end) / 2), partial: asOf < yearEnd }
}

const departmentsOf = (state, today) => {
  const people = employedOn(state, today)
  const leavers = leftBetween(state, `${yearOf(today)}-01-01`, today)
  const countIn = (list, dept) => list.filter((e) => e.deptId === dept.id).length
  return state.departments
    .map((dept) => ({ active: dept.active, name: dept.name, headcount: countIn(people, dept), left: countIn(leavers, dept) }))
    .filter((row) => row.active || row.left > 0)
    .map(({ active, ...row }) => row)
}

export const tenureReport = (state, today) => {
  const people = employedOn(state, today)
  const months = people.map((e) => fullMonthsBetween(e.hireDate, today))
  const leavers = leftBetween(state, '', today)
  return {
    headcount: people.length,
    averageMonths: months.length ? Math.round(months.reduce((a, b) => a + b, 0) / months.length) : null,
    bands: bandsOf(people.map((e) => fullYearsBetween(e.hireDate, today))),
    years: Array.from({ length: YEARS_SHOWN }, (_, i) => yearRow(state, yearOf(today) - i, today)),
    departments: departmentsOf(state, today),
    leaverCount: leavers.length,
    leaverBands: bandsOf(leavers.map((e) => fullYearsBetween(e.hireDate, e.leaveDate))),
  }
}

export const tenureText = (months) => {
  if (months === null) return '-'
  if (months < 1) return '1개월 미만'
  const parts = [Math.floor(months / 12) ? `${Math.floor(months / 12)}년` : '', months % 12 ? `${months % 12}개월` : '']
  return parts.filter(Boolean).join(' ')
}

export const tenureCsv = (state, today) => {
  const r = tenureReport(state, today)
  return toCsv([
    ['구분', '항목', '값'],
    ['기준', '기준일', today],
    ['근속', '재직 인원', r.headcount], ['근속', '평균 근속(개월)', r.averageMonths ?? ''],
    ...r.bands.map((b) => ['근속 기간별 인원', b.label, b.count]),
    ...r.years.flatMap((y) => [
      ['연초 인원', `${y.year}년`, y.start], ['연말 인원', `${y.year}년`, y.end],
      ['퇴사 인원', `${y.year}년`, y.left], ['퇴사율(%)', `${y.year}년`, y.rate ?? ''],
    ]),
    ...r.departments.map((d) => ['올해 부서별 퇴사 인원', d.name, d.left]),
    ...r.leaverBands.map((b) => ['퇴사자의 근속 기간별 인원', b.label, b.count]),
  ])
}
