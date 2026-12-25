// 직원 상세의 역량 평가 표: 최근 회차부터 둘씩 묶어 오래된 회차를 왼쪽에 둔다
import { employeeResults } from './reviews.js'

const CYCLES_PER_TABLE = 2

const chunk = (list, size) => (list.length ? [list.slice(0, size), ...chunk(list.slice(size), size)] : [])

const notesOf = (cycles, scores) => scores
  .map((s, i) => (s && (s.comment || s.previous)
    ? { cycle: cycles[i].cycle.name, comment: s.comment, version: s.version, previousScore: s.previous?.score ?? null, reason: s.previous?.reason ?? '' }
    : null))
  .filter(Boolean)

const toTable = (newestFirst) => {
  const cycles = newestFirst.toReversed()
  const competencies = new Map(newestFirst.flatMap((r) => r.scores.map((s) => [s.competency?.id, s.competency])))
  const rows = [...competencies].map(([id, competency]) => {
    const scores = cycles.map((r) => r.scores.find((s) => s.competency?.id === id) ?? null)
    return { competency, scores, change: scores.at(-1)?.change ?? null, notes: notesOf(cycles, scores) }
  })
  return { cycles: cycles.map(({ cycle, average }) => ({ cycle, average })), rows }
}

export const reviewTables = (state, employeeId) => chunk(employeeResults(state, employeeId), CYCLES_PER_TABLE).map(toTable)
