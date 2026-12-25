// 역량 점수 입력의 진행 상황과 다음에 입력할 직원. 저장하지 않고 점수 기록에서 계산한다.
import { isEmployed } from './employees.js'
import { competenciesFor, cycleSummary } from './reviews.js'

const statusOf = (filled, total) => {
  if (total === 0) return '항목 없음'
  if (filled === total) return '완료'
  return filled > 0 ? '일부' : '미입력'
}

// 직원의 직무에 맞는 역량에 모두 점수가 있어야 완료로 본다
export const scoreProgress = (state, cycleId, { deptId = '' } = {}) => {
  const scored = new Set(state.reviews.filter((r) => r.cycleId === cycleId).map((r) => `${r.employeeId}|${r.competencyId}`))
  const rows = state.employees
    .filter((e) => isEmployed(e) && (!deptId || e.deptId === deptId))
    .map((employee) => {
      const comps = competenciesFor(state, employee)
      const filled = comps.filter((c) => scored.has(`${employee.id}|${c.id}`)).length
      return { employee, status: statusOf(filled, comps.length) }
    })
  const targets = rows.filter((r) => r.status !== '항목 없음')
  return { rows, done: targets.filter((r) => r.status === '완료').length, total: targets.length }
}

// 직원 목록 순서로 지금 직원 다음부터 찾고, 끝까지 가면 처음부터 다시 찾는다
export const nextToScore = (state, cycleId, employeeId, options = {}) => {
  const { rows } = scoreProgress(state, cycleId, options)
  const at = rows.findIndex((r) => r.employee.id === employeeId)
  const others = [...rows.slice(at + 1), ...rows.slice(0, Math.max(at, 0))]
  return others.find((r) => r.status === '일부' || r.status === '미입력')?.employee ?? null
}

export const SCORE_STATUSES = ['미입력', '일부', '완료']

// 점수가 없는 직원은 어느 순서든 맨 아래에 둔다
const byAverage = (sort) => (a, b) => {
  if (a.average === null || b.average === null) return Number(a.average === null) - Number(b.average === null)
  return sort === 'high' ? b.average - a.average : a.average - b.average
}

// 점수·결과의 직원 목록: 입력 상태와 평균. 퇴사자는 그 회차에 점수가 있을 때만 나온다
export const scoreList = (state, cycleId, { deptId = '', status = '', sort = '' } = {}) => {
  const summary = cycleSummary(state, cycleId).filter((r) => r.employee)
  const averages = new Map(summary.map((r) => [r.employee.id, r.average]))
  const left = summary.filter(({ employee: e }) => !isEmployed(e) && (!deptId || e.deptId === deptId)).map(({ employee }) => ({ employee, status: '퇴사' }))
  const rows = [...scoreProgress(state, cycleId, { deptId }).rows, ...left]
    .map((row) => ({ ...row, average: averages.get(row.employee.id) ?? null }))
    .filter((row) => !status || row.status === status)
  return sort ? rows.toSorted(byAverage(sort)) : rows
}
