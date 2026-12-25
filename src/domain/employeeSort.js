// 직원 목록 정렬. 보여 주는 순서만 바꾸고 기록은 그대로 둔다
import { EMPLOYMENT_TYPES, STATUSES } from './employees.js'

export const NO_SORT = { sortKey: '', sortDir: '' }

const compareText = (a, b) => a.localeCompare(b, 'ko', { numeric: true })
const compareNumber = (a, b) => a - b

// 목록에 적힌 순서. 목록에 없으면 빈 값으로 본다
const orderIn = (list, value) => {
  const index = list.indexOf(value)
  return index < 0 ? null : index
}

const text = (key) => ({ value: (e) => e[key] || null, compare: compareText })
const order = (value) => ({ value, compare: compareNumber })

const COLUMNS = {
  empNo: text('empNo'),
  name: text('name'),
  deptId: order((e, state) => orderIn(state.departments.map((d) => d.id), e.deptId)),
  rank: order((e, state) => orderIn(state.ranks, e.rank)),
  job: text('job'),
  employmentType: order((e) => orderIn(EMPLOYMENT_TYPES, e.employmentType)),
  hireDate: text('hireDate'),
  leaveDate: text('leaveDate'),
  status: order((e) => orderIn(STATUSES, e.status)),
}

// 빈 값은 방향과 상관없이 맨 아래, 값이 같으면 사번 순서
export const sortEmployees = (state, employees, { sortKey, sortDir }) => {
  const column = Object.hasOwn(COLUMNS, sortKey) ? COLUMNS[sortKey] : null
  if (!column) return employees
  const direction = sortDir === 'desc' ? -1 : 1
  const compare = (a, b) => {
    if (a.value === null || b.value === null) return Number(a.value === null) - Number(b.value === null)
    return column.compare(a.value, b.value) * direction
  }
  return employees
    .map((employee) => ({ employee, value: column.value(employee, state) }))
    .toSorted((a, b) => compare(a, b) || compareText(a.employee.empNo, b.employee.empNo))
    .map(({ employee }) => employee)
}

// 같은 제목을 누르면 오름차순 → 내림차순 → 처음 순서
export const nextSort = ({ sortKey, sortDir }, key) => {
  if (sortKey !== key) return { sortKey: key, sortDir: 'asc' }
  return sortDir === 'asc' ? { sortKey: key, sortDir: 'desc' } : NO_SORT
}
