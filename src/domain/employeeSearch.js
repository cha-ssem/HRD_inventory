// 증명서를 발급할 직원 찾기: 이름·사번·부서·직급·상태. 띄어 쓴 낱말이 모두 맞아야 한다
import { departmentName } from './organization.js'
import { clean } from './result.js'

export const employeeLabel = (state, emp) =>
  [`${emp.name} (${emp.empNo})`, departmentName(state, emp.deptId), emp.rank, emp.status === '재직' ? '' : emp.status].filter(Boolean).join(' · ')

export const findEmployees = (state, query) => {
  const words = clean(query).toLowerCase().split(/\s+/).filter(Boolean)
  const textOf = (emp) => [emp.name, emp.empNo, departmentName(state, emp.deptId), emp.rank, emp.status].join('\n').toLowerCase()
  return state.employees
    .filter((emp) => words.every((word) => textOf(emp).includes(word)))
    .toSorted((a, b) => a.name.localeCompare(b.name, 'ko'))
}
