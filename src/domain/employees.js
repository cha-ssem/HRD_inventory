import { isValidDate } from './dates.js'
import { clean, fail, ok, replaceById } from './result.js'

export const EMPLOYMENT_TYPES = ['정규직', '계약직', '파견', '인턴']
export const EDITABLE_STATUSES = ['재직', '휴직']
export const STATUSES = ['재직', '휴직', '퇴사']

const EMP_NO_PATTERN = /^[A-Za-z0-9-]{1,20}$/

export const isEmployed = (emp) => emp.status !== '퇴사'

export const findEmployee = (state, id) => state.employees.find((emp) => emp.id === id)

const normalizeInput = (input) => ({
  empNo: clean(input.empNo),
  name: clean(input.name),
  deptId: clean(input.deptId),
  rank: clean(input.rank),
  job: clean(input.job),
  hireDate: clean(input.hireDate),
  employmentType: clean(input.employmentType),
})

const validateFields = (state, data) => {
  const dept = state.departments.find((d) => d.id === data.deptId)
  if (!data.empNo) return '사번을 입력해 주세요.'
  if (!EMP_NO_PATTERN.test(data.empNo)) return '사번은 영문, 숫자, 하이픈(-)으로 20자 이내로 입력해 주세요.'
  if (!data.name) return '이름을 입력해 주세요.'
  if (data.name.length > 30) return '이름은 30자 이내로 입력해 주세요.'
  if (!dept) return '부서를 선택해 주세요.'
  if (!dept.active) return '사용하지 않는 부서입니다. 다른 부서를 선택해 주세요.'
  if (!state.ranks.includes(data.rank)) return '직급을 목록에서 선택해 주세요.'
  if (data.job.length > 30) return '직무는 30자 이내로 입력해 주세요.'
  if (!isValidDate(data.hireDate)) return '입사일을 올바른 날짜로 입력해 주세요.'
  if (!EMPLOYMENT_TYPES.includes(data.employmentType)) return '고용 형태를 목록에서 선택해 주세요.'
  return ''
}

const duplicateEmpNo = (state, empNo, exceptId) =>
  state.employees.some((emp) => emp.id !== exceptId && emp.empNo.toLowerCase() === empNo.toLowerCase())

export const addEmployee = (state, input, ctx) => {
  const data = normalizeInput(input)
  const error = validateFields(state, data)
  if (error) return fail(error)
  if (duplicateEmpNo(state, data.empNo)) return fail(`사번 ${data.empNo}은 이미 등록되어 있습니다.`)
  const at = ctx.now()
  const created = { id: ctx.newId(), ...data, leaveDate: '', status: '재직', createdAt: at, updatedAt: at }
  return ok({ ...state, employees: [...state.employees, created] }, created)
}

export const updateEmployee = (state, id, input, ctx) => {
  const current = findEmployee(state, id)
  if (!current) return fail('직원을 찾을 수 없습니다.')
  const data = normalizeInput(input)
  const error = validateFields(state, data)
  if (error) return fail(error)
  if (duplicateEmpNo(state, data.empNo, id)) return fail(`사번 ${data.empNo}은 이미 등록되어 있습니다.`)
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
  const employees = replaceById(state.employees, id, { status: '퇴사', leaveDate, updatedAt: ctx.now() })
  return ok({ ...state, employees })
}

const matchesQuery = (emp, query) => {
  const q = clean(query).toLowerCase()
  return !q || emp.name.toLowerCase().includes(q) || emp.empNo.toLowerCase().includes(q)
}

const matchesStatus = (emp, status) => {
  if (!status) return true
  if (status === 'employed') return isEmployed(emp)
  return emp.status === status
}

export const searchEmployees = (employees, { query = '', deptId = '', status = '' } = {}) =>
  employees.filter((emp) => matchesQuery(emp, query) && (!deptId || emp.deptId === deptId) && matchesStatus(emp, status))
