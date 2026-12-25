// 교육 전후 점수 비교 (Step 6-3). 확정한 두 회차 사이에 교육을 들은 직원과 듣지 않은 직원의 변화를 나란히 놓는다.
// 결과는 저장하지 않고, 직원을 알아볼 수 있는 값은 담지 않는다.
import { competencyIdsOf } from './courses.js'

// 양쪽이 각각 이 인원 이상일 때만 평균을 낸다. 적으면 한두 명의 점수에 크게 흔들리고 누구인지 짐작할 수 있다
export const MIN_GROUP = 5

const round1 = (value) => Math.round(value * 10) / 10

const endsBefore = (a, b) => a.endDate < b.startDate

// 고를 수 있는 회차와 고른 회차. 맞지 않는 값이면 가장 최근 회차로 바꾼다. 비교할 두 회차가 없으면 null
export const pickCycles = (state, beforeId = '', afterId = '') => {
  const closed = state.cycles.filter((c) => c.status === '확정').toSorted((a, b) => a.startDate.localeCompare(b.startDate))
  const befores = closed.filter((c) => closed.some((later) => endsBefore(c, later)))
  if (!befores.length) return null
  const before = befores.find((c) => c.id === beforeId) ?? befores.at(-1)
  const afters = closed.filter((c) => endsBefore(before, c))
  return { befores, afters, before, after: afters.find((c) => c.id === afterId) ?? afters.at(-1) }
}

const scoresIn = (state, cycleId, competencyId) => new Map(state.reviews
  .filter((r) => r.cycleId === cycleId && r.competencyId === competencyId)
  .map((r) => [r.employeeId, r.score]))

const within = (date, cycle) => date >= cycle.startDate && date <= cycle.endDate

// 평가 기간 중에 이수하면 점수를 매기기 전에 들었는지 알 수 없어 양쪽에서 모두 뺀다
const groupOf = (dates, before, after) => {
  if (dates.some((d) => within(d, before) || within(d, after))) return 'excluded'
  return dates.some((d) => d > before.endDate && d < after.startDate) ? 'trained' : 'others'
}

const average = (values) => round1(values.reduce((a, b) => a + b, 0) / values.length)

const summarize = (pairs, comparable) => {
  if (!comparable) return { count: pairs.length, before: null, after: null, change: null }
  const before = average(pairs.map((p) => p.before))
  const after = average(pairs.map((p) => p.after))
  return { count: pairs.length, before, after, change: round1(after - before) }
}

const compareOne = (state, before, after, competency) => {
  const linked = state.courses.filter((c) => competencyIdsOf(c).includes(competency.id))
  const linkedIds = new Set(linked.map((c) => c.id))
  const taken = state.enrollments.filter((r) => r.completed && !r.cancelled && linkedIds.has(r.courseId))
  const afterScores = scoresIn(state, after.id, competency.id)
  const pairs = [...scoresIn(state, before.id, competency.id)]
    .filter(([id]) => afterScores.has(id))
    .map(([id, score]) => ({
      before: score, after: afterScores.get(id), group: groupOf(taken.filter((r) => r.employeeId === id).map((r) => r.date), before, after),
    }))
  const inGroup = (name) => pairs.filter((p) => p.group === name)
  const comparable = inGroup('trained').length >= MIN_GROUP && inGroup('others').length >= MIN_GROUP
  const trained = summarize(inGroup('trained'), comparable)
  const others = summarize(inGroup('others'), comparable)
  return {
    competency, courses: linked.map((c) => c.title), comparable, excluded: inGroup('excluded').length,
    trained, others, gap: comparable ? round1(trained.change - others.change) : null,
  }
}

export const trainingComparison = (state, beforeId, afterId) => {
  const before = state.cycles.find((c) => c.id === beforeId)
  const after = state.cycles.find((c) => c.id === afterId)
  return state.competencies
    .filter((c) => c.active)
    .map((competency) => compareOne(state, before, after, competency))
    .toSorted((a, b) => Number(b.comparable) - Number(a.comparable))
}
