import { isEmployed } from './employees.js'
import { clean, fail, ok, replaceById } from './result.js'

const nameTaken = (state, name, exceptId) => state.departments.some((d) => d.id !== exceptId && d.name === name)

export const addDepartment = (state, rawName, ctx) => {
  const name = clean(rawName)
  if (!name) return fail('부서 이름을 입력해 주세요.')
  if (nameTaken(state, name)) return fail('같은 이름의 부서가 있습니다.')
  const at = ctx.now()
  const dept = { id: ctx.newId(), name, active: true, createdAt: at, updatedAt: at }
  return ok({ ...state, departments: [...state.departments, dept] }, dept)
}

export const renameDepartment = (state, id, rawName, ctx) => {
  const name = clean(rawName)
  if (!state.departments.some((d) => d.id === id)) return fail('부서를 찾을 수 없습니다.')
  if (!name) return fail('부서 이름을 입력해 주세요.')
  if (nameTaken(state, name, id)) return fail('같은 이름의 부서가 있습니다.')
  return ok({ ...state, departments: replaceById(state.departments, id, { name, updatedAt: ctx.now() }) })
}

export const setDepartmentActive = (state, id, active, ctx) => {
  if (!state.departments.some((d) => d.id === id)) return fail('부서를 찾을 수 없습니다.')
  const members = state.employees.filter((emp) => emp.deptId === id && isEmployed(emp)).length
  if (!active && members > 0) return fail(`재직 중인 직원이 ${members}명 있어 사용 중지할 수 없습니다.`)
  return ok({ ...state, departments: replaceById(state.departments, id, { active, updatedAt: ctx.now() }) })
}

// 직급 목록은 설정에 속하므로 바꾸면 설정의 고친 시각을 남긴다 (시트 연동에서 최신 쪽을 가리는 데 쓴다)
const touchSettings = (state, ctx) => ({ ...state.settings, updatedAt: ctx.now() })

export const addRank = (state, rawName, ctx) => {
  const name = clean(rawName)
  if (!name) return fail('직급 이름을 입력해 주세요.')
  if (state.ranks.includes(name)) return fail('이미 있는 직급입니다.')
  return ok({ ...state, ranks: [...state.ranks, name], settings: touchSettings(state, ctx) })
}

export const removeRank = (state, name, ctx) => {
  if (state.employees.some((emp) => emp.rank === name)) return fail('이 직급을 쓰는 직원이 있어 지울 수 없습니다.')
  return ok({ ...state, ranks: state.ranks.filter((rank) => rank !== name), settings: touchSettings(state, ctx) })
}

export const departmentName = (state, id) => state.departments.find((d) => d.id === id)?.name ?? '(없음)'
