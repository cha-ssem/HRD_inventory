import { toCsv } from './csv.js'
import { isValidDate, lastDayOf, monthOf } from './dates.js'
import { isEmployed } from './employees.js'
import { cancelRecord } from './enrollments.js'
import { leaveDaysWithin } from './leave.js'
import { departmentName } from './organization.js'
import { clean, fail, ok } from './result.js'

export const ATTENDANCE_TYPES = ['출근', '지각', '조퇴', '결근', '출장', '교육', '휴가']

export const recordAttendance = (state, entry, ctx) => {
  const emp = state.employees.find((e) => e.id === entry.employeeId)
  if (!emp) return fail('직원을 선택해 주세요.')
  if (!isEmployed(emp)) return fail('퇴사한 직원에게는 기록할 수 없습니다.')
  if (!isValidDate(entry.date)) return fail('날짜를 올바르게 입력해 주세요.')
  if (!ATTENDANCE_TYPES.includes(entry.type)) return fail('근태 구분을 목록에서 선택해 주세요.')
  if (entry.date < emp.hireDate) return fail(`입사일(${emp.hireDate}) 이전 날짜에는 기록할 수 없습니다.`)
  const exists = state.attendance.some((r) => !r.cancelled && r.employeeId === emp.id && r.date === entry.date)
  if (exists) return fail('이미 이 날짜에 기록이 있습니다. 기존 기록을 취소한 뒤 다시 입력해 주세요.')
  const record = {
    id: ctx.newId(), employeeId: emp.id, date: entry.date, type: entry.type, note: clean(entry.note), cancelled: false, createdAt: ctx.now(), updatedAt: ctx.now(),
  }
  return ok({ ...state, attendance: [...state.attendance, record] }, record)
}

export const cancelAttendance = (state, id, ctx) => {
  const result = cancelRecord(state.attendance, id, ctx)
  return result.ok ? ok({ ...state, attendance: result.state }) : result
}

const activeInMonth = (state, month) => state.attendance.filter((r) => !r.cancelled && monthOf(r.date) === month)

const emptyCounts = () => Object.fromEntries(ATTENDANCE_TYPES.map((type) => [type, 0]))

const periodOf = (month, asOf) => {
  const end = lastDayOf(month)
  return { start: `${month}-01`, end: asOf && asOf < end ? asOf : end }
}

// 그달에 쓴 휴가. 종류는 드러내지 않고 일수만 센다
const leavesInMonth = (state, { start, end }) => state.leaves
  .map((r) => ({ employeeId: r.employeeId, startDate: r.startDate < start ? start : r.startDate, endDate: r.endDate > end ? end : r.endDate, days: leaveDaysWithin(state, r, start, end) }))
  .filter((r) => r.days > 0)

// 근태에 「휴가」로 적은 날이 휴가 기록에도 있으면 두 번 세지 않는다
const countedElsewhere = (leaves, r) => r.type === '휴가'
  && leaves.some((l) => l.employeeId === r.employeeId && l.startDate <= r.date && r.date <= l.endDate)

// 휴가는 기준일(asOf)까지 쓴 날만 세어 월간 보고서와 맞춘다
export const monthlySummary = (state, { month, deptId = '', asOf = '' }) => {
  const leaves = leavesInMonth(state, periodOf(month, asOf))
  const records = activeInMonth(state, month).filter((r) => !countedElsewhere(leaves, r))
  const hasAny = new Set([...records, ...leaves].map((r) => r.employeeId))
  return state.employees
    .filter((emp) => (isEmployed(emp) || hasAny.has(emp.id)) && (!deptId || emp.deptId === deptId))
    .map((employee) => {
      const counts = records
        .filter((r) => r.employeeId === employee.id)
        .reduce((acc, r) => ({ ...acc, [r.type]: acc[r.type] + 1 }), emptyCounts())
      const days = leaves.filter((l) => l.employeeId === employee.id).reduce((sum, l) => sum + l.days, 0)
      return { employee, counts: { ...counts, 휴가: counts.휴가 + days } }
    })
}

// 출근은 기본이라 기록으로 치지 않는다
export const hasMonthlyRecord = ({ counts }) => Object.entries(counts).some(([type, count]) => type !== '출근' && count > 0)

const leaveSpan = (l) => (l.startDate === l.endDate ? l.startDate : `${l.startDate} ~ ${l.endDate}`)

// 휴가 메모에는 종류를 짐작할 내용이 있을 수 있어 싣지 않는다
export const attendanceCsv = (state, { month, asOf = '' }) => {
  const byId = new Map(state.employees.map((emp) => [emp.id, emp]))
  const leaves = leavesInMonth(state, periodOf(month, asOf))
  const rows = [
    ...activeInMonth(state, month).filter((r) => !countedElsewhere(leaves, r))
      .map((r) => ({ ...r, text: r.date, days: r.type === '휴가' ? 1 : '' })),
    ...leaves.map((l) => ({ employeeId: l.employeeId, date: l.startDate, text: leaveSpan(l), type: '휴가', note: '', days: l.days })),
  ].toSorted((a, b) => a.date.localeCompare(b.date)).map((r) => {
    const emp = byId.get(r.employeeId)
    return [emp?.empNo ?? '', emp?.name ?? '', departmentName(state, emp?.deptId), r.text, r.type, r.note, r.days]
  })
  return toCsv([['사번', '이름', '부서', '날짜', '구분', '메모', '휴가 일수'], ...rows])
}
