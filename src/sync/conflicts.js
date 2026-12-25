// 겹친 기록: 마지막으로 맞춘 뒤 이 PC와 다른 PC가 같은 기록을 따로 고친 경우 (Step 2-3)
// 시트(먼저 올린 쪽) 내용을 두고, 이 PC 내용은 목록에 보관했다가 사용자가 고르게 한다.
import { fail, ok } from '../domain/result.js'
import { stateProblem } from '../domain/stateSchema.js'
import { applyRecord, SETTINGS_TABLE } from './records.js'

// 고친 시각 같은 기록용 칸은 비교하지 않는다
const IGNORED = new Set(['updatedAt', 'cancelledAt', 'closedAt'])
const HIDDEN = new Set([...IGNORED, 'id', 'createdAt', 'history', 'version'])

const stable = (value) => {
  if (Array.isArray(value)) return value.map(stable)
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(Object.keys(value).sort().map((k) => [k, stable(value[k])]))
}
const comparable = (record) => JSON.stringify(stable(Object.fromEntries(Object.entries(record ?? {}).filter(([k]) => !IGNORED.has(k)))))

export const sameContent = (a, b) => comparable(a) === comparable(b)

export const diffFields = (mine, theirs) => [...new Set([...Object.keys(theirs ?? {}), ...Object.keys(mine ?? {})])]
  .filter((field) => !HIDDEN.has(field))
  .filter((field) => JSON.stringify(stable(mine?.[field])) !== JSON.stringify(stable(theirs?.[field])))
  .map((field) => ({ field, mine: mine?.[field], theirs: theirs?.[field] }))

export const conflictKey = (table, id) => `${table}:${id}`

// 같은 기록이 다시 겹치면 최신 것으로 바꾼다. 건수 제한은 두지 않는다 (사용자가 고르기 전에 지우지 않도록).
export const addConflicts = (list, found, at) => {
  const keys = new Set(found.map((c) => c.key))
  return [...list.filter((c) => !keys.has(c.key)), ...found.map((c) => ({ ...c, at }))]
}

export const removeConflict = (list, key) => list.filter((c) => c.key !== key)

// 이름처럼 겹치면 안 되는 칸
const UNIQUE = { employees: 'empNo', departments: 'name', courses: 'title', competencies: 'name', leaveTypes: 'name' }

const uniqueProblem = (state, table, record) => {
  const field = UNIQUE[table]
  if (!field) return ''
  const value = String(record[field] ?? '').toLowerCase()
  const taken = state[table].some((r) => r.id !== record.id && String(r[field] ?? '').toLowerCase() === value)
  if (!taken) return ''
  return table === 'employees'
    ? `사번 ${record.empNo}은 다른 직원이 쓰고 있어 바꿀 수 없습니다. [시트 내용 그대로 두기]를 고른 뒤 다시 입력해 주세요.`
    : `「${record[field]}」은 다른 기록이 쓰고 있어 바꿀 수 없습니다. [시트 내용 그대로 두기]를 고른 뒤 다시 입력해 주세요.`
}

const referenceProblem = (state, table, record) => {
  if (table === 'employees' && !state.departments.some((d) => d.id === record.deptId)) return '이 PC 내용의 부서가 시트에 없어 바꿀 수 없습니다.'
  if (record.employeeId && !state.employees.some((e) => e.id === record.employeeId)) return '이 PC 내용의 직원이 시트에 없어 바꿀 수 없습니다.'
  return ''
}

// [이 PC 내용으로 바꾸기]: 보관한 내용을 지금 시각으로 다시 저장한다 (다음 맞추기에 시트로 간다)
export const useMine = (state, conflict, ctx) => {
  const record = { ...conflict.mine, updatedAt: ctx.now() }
  if (conflict.table !== SETTINGS_TABLE) {
    const problem = uniqueProblem(state, conflict.table, record) || referenceProblem(state, conflict.table, record)
    if (problem) return fail(problem)
  }
  const next = applyRecord(state, conflict.table, record)
  const problem = stateProblem(next)
  return problem ? fail(`이 PC 내용의 형식이 맞지 않아 바꿀 수 없습니다. ${problem}`) : ok(next)
}
