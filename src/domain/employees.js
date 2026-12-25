import { isValidDate } from './dates.js'
import { emailOwner, emailProblem, hasCompanyEmail } from './email.js'
import { clean, fail, ok, replaceById } from './result.js'

const active = (list, employeeId) => list.filter((r) => !r.cancelled && r.employeeId === employeeId)

// 입사일보다 앞선 기록 건수 (취소 기록 제외)
const recordsBefore = (state, employeeId, date) =>
  active(state.enrollments, employeeId).filter((r) => r.date < date).length
  + active(state.attendance, employeeId).filter((r) => r.date < date).length
  + active(state.leaves, employeeId).filter((r) => r.startDate < date).length

// 퇴사일 다음 날부터 시작하는 기록 (취소 기록 제외)
const laterRecords = (state, employeeId, leaveDate) => ({
  attendance: active(state.attendance, employeeId).filter((r) => r.date > leaveDate),
  leaves: active(state.leaves, employeeId).filter((r) => r.startDate > leaveDate),
  enrollments: active(state.enrollments, employeeId).filter((r) => r.date > leaveDate),
})

export const recordsAfter = (state, employeeId, leaveDate) => {
  const later = laterRecords(state, employeeId, leaveDate)
  const counts = { attendance: later.attendance.length, leaves: later.leaves.length, enrollments: later.enrollments.length }
  return { ...counts, total: counts.attendance + counts.leaves + counts.enrollments }
}

const cancelIds = (list, ids, at) => list.map((r) => (ids.has(r.id) ? { ...r, cancelled: true, cancelledAt: at, updatedAt: at } : r))

export const EMPLOYMENT_TYPES = ['정규직', '계약직', '파견', '인턴']
export const EDITABLE_STATUSES = ['재직', '휴직']
export const STATUSES = ['재직', '휴직', '퇴사']

const EMP_NO_PATTERN = /^[A-Za-z0-9-]{1,20}$/

export const isEmployed = (emp) => emp.status !== '퇴사'

// 퇴사일이 그날이거나 앞이면 그날 인원에서 뺀다 (전월 인원 + 입사 - 퇴사 = 월말 인원)
export const employedOn = (state, date) => state.employees.filter((e) => e.hireDate <= date && !(e.leaveDate && e.leaveDate <= date))

export const findEmployee = (state, id) => state.employees.find((emp) => emp.id === id)

const normalizeInput = (input) => ({
  empNo: clean(input.empNo),
  name: clean(input.name),
  deptId: clean(input.deptId),
  rank: clean(input.rank),
  job: clean(input.job),
  hireDate: clean(input.hireDate),
  employmentType: clean(input.employmentType),
  companyEmail: clean(input.companyEmail),
  personalEmail: clean(input.personalEmail),
})

// 퇴사자가 원래 부서에 그대로 있으면 그 부서를 사용 중지했어도 고칠 수 있다 (2-0 리뷰 L4)
const keepsClosedDept = (current, data) => current?.status === '퇴사' && current.deptId === data.deptId

const validateFields = (state, data, current) => {
  const dept = state.departments.find((d) => d.id === data.deptId)
  if (!data.empNo) return '사번을 입력해 주세요.'
  if (!EMP_NO_PATTERN.test(data.empNo)) return '사번은 영문, 숫자, 하이픈(-)으로 20자 이내로 입력해 주세요.'
  if (!data.name) return '이름을 입력해 주세요.'
  if (data.name.length > 30) return '이름은 30자 이내로 입력해 주세요.'
  if (!dept) return '부서를 선택해 주세요.'
  if (!dept.active && !keepsClosedDept(current, data)) return '사용하지 않는 부서입니다. 다른 부서를 선택해 주세요.'
  if (!state.ranks.includes(data.rank)) return '직급을 목록에서 선택해 주세요.'
  if (data.job.length > 30) return '직무는 30자 이내로 입력해 주세요.'
  if (!isValidDate(data.hireDate)) return '입사일을 올바른 날짜로 입력해 주세요.'
  if (!EMPLOYMENT_TYPES.includes(data.employmentType)) return '고용 형태를 목록에서 선택해 주세요.'
  return emailProblem(data, current)
}

const duplicateProblem = (state, { empNo, companyEmail }, exceptId) => {
  if (state.employees.some((emp) => emp.id !== exceptId && emp.empNo.toLowerCase() === empNo.toLowerCase())) return `사번 ${empNo}은 이미 등록되어 있습니다.`
  const owner = emailOwner(state.employees, companyEmail, exceptId)
  return owner ? `회사메일 ${companyEmail}은 ${owner.name}(${owner.empNo}) 님이 쓰고 있습니다.` : ''
}

export const addEmployee = (state, input, ctx) => {
  const data = normalizeInput(input)
  const error = validateFields(state, data) || duplicateProblem(state, data)
  if (error) return fail(error)
  const at = ctx.now()
  const created = { id: ctx.newId(), ...data, leaveDate: '', status: '재직', createdAt: at, updatedAt: at }
  return ok({ ...state, employees: [...state.employees, created] }, created)
}

export const updateEmployee = (state, id, input, ctx) => {
  const current = findEmployee(state, id)
  if (!current) return fail('직원을 찾을 수 없습니다.')
  const data = normalizeInput(input)
  // 퇴사자는 주소를 새 직원이 이어받았어도 다른 정보를 고칠 수 있다
  const checked = current.status === '퇴사' ? { ...data, companyEmail: '' } : data
  const error = validateFields(state, data, current) || duplicateProblem(state, checked, id)
  if (error) return fail(error)
  const early = data.hireDate > current.hireDate ? recordsBefore(state, id, data.hireDate) : 0
  if (early) return fail(`입사일(${data.hireDate})보다 앞선 기록이 ${early}건 있습니다. 그 기록을 먼저 취소하거나 입사일을 다시 확인해 주세요.`)
  const requested = input.status === undefined ? current.status : clean(input.status)
  const status = current.status === '퇴사' ? '퇴사' : requested
  if (current.status !== '퇴사' && !EDITABLE_STATUSES.includes(requested)) {
    return fail('상태는 재직 또는 휴직만 고를 수 있습니다. 퇴사는 [퇴사 처리]를 써 주세요.')
  }
  const employees = replaceById(state.employees, id, { ...data, status, updatedAt: ctx.now() })
  return ok({ ...state, employees })
}

export const retireEmployee = (state, id, leaveDate, ctx) => {
  const current = findEmployee(state, id)
  if (!current) return fail('직원을 찾을 수 없습니다.')
  if (current.status === '퇴사') return fail('이미 퇴사 처리된 직원입니다.')
  if (!isValidDate(leaveDate)) return fail('퇴사일을 올바른 날짜로 입력해 주세요.')
  if (leaveDate < current.hireDate) return fail(`퇴사일은 입사일(${current.hireDate}) 이후여야 합니다.`)
  // 퇴사일 이후 기록은 지우지 않고 함께 취소한다 (2-0 리뷰 M4)
  const at = ctx.now()
  const later = laterRecords(state, id, leaveDate)
  const ids = (key) => new Set(later[key].map((r) => r.id))
  return ok({
    ...state,
    employees: replaceById(state.employees, id, { status: '퇴사', leaveDate, updatedAt: at }),
    attendance: cancelIds(state.attendance, ids('attendance'), at),
    leaves: cancelIds(state.leaves, ids('leaves'), at),
    enrollments: cancelIds(state.enrollments, ids('enrollments'), at),
  })
}

const matchesQuery = (emp, query) => {
  const q = clean(query).toLowerCase()
  return !q || [emp.name, emp.empNo, emp.job].some((text) => (text ?? '').toLowerCase().includes(q))
}

const matchesStatus = (emp, status) => {
  if (!status) return true
  if (status === 'employed') return isEmployed(emp)
  return emp.status === status
}

const inYear = (date, year) => !year || (date ?? '').startsWith(`${year}-`)

// 고른 조건에 모두 맞는 직원만. 빈 조건은 거르지 않는다
export const searchEmployees = (employees, {
  query = '', deptId = '', status = '', rank = '', employmentType = '', hireYear = '', leaveYear = '', mail = '',
} = {}) => employees.filter((emp) => matchesQuery(emp, query)
  && (!deptId || emp.deptId === deptId)
  && (!rank || emp.rank === rank)
  && (!employmentType || emp.employmentType === employmentType)
  && matchesStatus(emp, status)
  && (!mail || hasCompanyEmail(emp) === (mail === 'set'))
  && inYear(emp.hireDate, hireYear)
  && inYear(emp.leaveDate, leaveYear))

// 그 날짜 항목(hireDate, leaveDate)에 실제로 있는 연도. 최근 해부터
export const yearsIn = (employees, key) =>
  [...new Set(employees.map((emp) => emp[key]).filter(Boolean).map((date) => date.slice(0, 4)))].sort().reverse()

export const showsLeavers = (status) => status === '' || status === '퇴사'

// 목록 순서: 퇴사자만 볼 때는 최근에 퇴사한 순서, 나머지는 등록된 순서
export const listEmployees = (employees, filters) => {
  const found = searchEmployees(employees, filters)
  return filters.status === '퇴사' ? found.toSorted((a, b) => (b.leaveDate ?? '').localeCompare(a.leaveDate ?? '')) : found
}
