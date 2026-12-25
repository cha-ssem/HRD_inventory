// 법정 의무교육 대장 (Step 5). 대상·미이수 판단은 의무교육 점검 화면과 같은 규칙(mandatoryStatus)을 쓴다.
import { toCsv } from './csv.js'
import { isEmployed } from './employees.js'
import { completedEnrollments } from './enrollments.js'
import { mandatoryStatus } from './mandatory.js'
import { departmentName } from './organization.js'

const byEmpNo = (a, b) => a.empNo.localeCompare(b.empNo, 'ko', { numeric: true })

const byDeptThenEmpNo = (state) => {
  const order = new Map(state.departments.map((d, i) => [d.id, i]))
  return (a, b) => (order.get(a.deptId) ?? Infinity) - (order.get(b.deptId) ?? Infinity) || byEmpNo(a, b)
}

const noteOf = (emp, isTarget) => {
  if (!isEmployed(emp)) return '퇴사'
  if (!isTarget) return '대상 외'
  return emp.status === '휴직' ? '휴직' : ''
}

export const percent = (part, whole) => (whole ? Math.round((part / whole) * 1000) / 10 : null)

// 과정 하나의 대장. 대상 직원 다음에, 교육을 받은 퇴사자와 대상 외 직원을 비고와 함께 적는다(이수율에는 넣지 않음)
export const mandatoryLedger = (state, year, courseId) => {
  const status = mandatoryStatus(state, year).find((row) => row.course.id === courseId)
  if (!status) return null
  const { course, targets, incomplete } = status
  const records = completedEnrollments(state.enrollments, year).filter((r) => r.courseId === courseId)
  const targetIds = new Set(targets.map((e) => e.id))
  const trained = new Set(records.map((r) => r.employeeId))
  const others = state.employees.filter((e) => trained.has(e.id) && !targetIds.has(e.id))
  const people = [
    ...targets.toSorted(byDeptThenEmpNo(state)),
    ...others.filter((e) => !isEmployed(e)).toSorted(byEmpNo),
    ...others.filter(isEmployed).toSorted(byEmpNo),
  ]
  const rows = people.map((employee) => {
    const mine = records.filter((r) => r.employeeId === employee.id)
    const hours = mine.reduce((sum, r) => sum + r.hours, 0)
    return {
      employee, hours, dates: mine.map((r) => r.date).toSorted(),
      done: hours >= course.requiredHours, note: noteOf(employee, targetIds.has(employee.id)),
    }
  })
  const done = targets.length - incomplete.length
  return { course, year, rows, summary: { targets: targets.length, done, incomplete: incomplete.length, rate: percent(done, targets.length) } }
}

export const ledgerCsv = (state, year, courseId) => {
  const ledger = mandatoryLedger(state, year, courseId)
  const rows = (ledger?.rows ?? []).map((row, i) => [
    i + 1, departmentName(state, row.employee.deptId), row.employee.empNo, row.employee.name, row.employee.rank,
    row.dates.join(' / '), row.hours, row.done ? '이수' : '미이수', row.note,
  ])
  return toCsv([['번호', '부서', '사번', '이름', '직급', '교육일', '이수 시간', '이수 여부', '비고'], ...rows])
}
