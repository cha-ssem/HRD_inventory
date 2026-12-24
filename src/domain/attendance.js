import { toCsv } from './csv.js'
import { isValidDate, monthOf } from './dates.js'
import { isEmployed } from './employees.js'
import { cancelRecord } from './enrollments.js'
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

export const monthlySummary = (state, { month, deptId = '' }) => {
  const records = activeInMonth(state, month)
  return state.employees
    .filter((emp) => (isEmployed(emp) || records.some((r) => r.employeeId === emp.id)) && (!deptId || emp.deptId === deptId))
    .map((employee) => ({
      employee,
      counts: records
        .filter((r) => r.employeeId === employee.id)
        .reduce((acc, r) => ({ ...acc, [r.type]: acc[r.type] + 1 }), emptyCounts()),
    }))
}

export const attendanceCsv = (state, { month }) => {
  const byId = new Map(state.employees.map((emp) => [emp.id, emp]))
  const rows = activeInMonth(state, month)
    .toSorted((a, b) => a.date.localeCompare(b.date))
    .map((r) => {
      const emp = byId.get(r.employeeId)
      return [emp?.empNo ?? '', emp?.name ?? '', departmentName(state, emp?.deptId), r.date, r.type, r.note]
    })
  return toCsv([['사번', '이름', '부서', '날짜', '구분', '메모'], ...rows])
}
