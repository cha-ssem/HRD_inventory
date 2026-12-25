// 역량마다 최근 평가, 연결된 과정, 교육 전후 비교를 한 줄로 (역량 평가 → 교육 추천·전후 비교)
import { pickCycles, trainingComparison } from './trainingComparison.js'
import { trainingNeeds } from './trainingNeeds.js'

export const trainingOverview = (state, beforeId = '', afterId = '') => {
  const { evaluated, competencies, people } = trainingNeeds(state)
  const cycles = pickCycles(state, beforeId, afterId)
  const compared = cycles ? trainingComparison(state, cycles.before.id, cycles.after.id) : []
  const activeTitles = new Set(state.courses.filter((c) => c.active).map((c) => c.title))
  const shown = new Set(competencies.map((r) => r.competency.id))
  // 최근 평가가 없는 역량도 전후 비교에는 있을 수 있어 맨 아래에 남긴다
  const rest = compared.filter((r) => !shown.has(r.competency.id))
    .map((r) => ({ competency: r.competency, evaluated: 0, average: null, lowCount: 0, courses: r.courses.filter((t) => activeTitles.has(t)) }))
  const rows = [...competencies, ...rest].map((row) => {
    const comparison = compared.find((c) => c.competency.id === row.competency.id) ?? null
    // 비교에는 지금 사용을 중지한 과정을 들은 직원도 들어간다
    return { ...row, comparison, stopped: comparison ? comparison.courses.filter((t) => !activeTitles.has(t)) : [] }
  })
  return { evaluated, people, cycles, rows }
}
