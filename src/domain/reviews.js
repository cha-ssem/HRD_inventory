import { toNumber } from './courses.js'
import { isValidDate } from './dates.js'
import { clean, fail, ok, replaceById } from './result.js'

export const COMPETENCY_CATEGORIES = ['공통', '직무', '리더십']

const splitJobs = (value) => (Array.isArray(value) ? value : clean(value).split(','))
  .map((job) => clean(job))
  .filter(Boolean)

const normalizeCompetency = (input) => ({
  name: clean(input.name),
  category: clean(input.category),
  description: clean(input.description),
  scaleMax: toNumber(input.scaleMax),
  jobs: splitJobs(input.jobs ?? ''),
})

const validateCompetency = (state, data, exceptId) => {
  if (!data.name) return '역량 이름을 입력해 주세요.'
  if (state.competencies.some((c) => c.id !== exceptId && c.name === data.name)) return '같은 이름의 역량이 있습니다.'
  if (!COMPETENCY_CATEGORIES.includes(data.category)) return '분류를 목록에서 선택해 주세요.'
  if (!(Number.isInteger(data.scaleMax) && data.scaleMax >= 3 && data.scaleMax <= 10)) return '평가 척도는 3~10점 사이로 입력해 주세요.'
  return ''
}

export const addCompetency = (state, input, ctx) => {
  const data = normalizeCompetency(input)
  const error = validateCompetency(state, data)
  if (error) return fail(error)
  const at = ctx.now()
  const created = { id: ctx.newId(), ...data, active: true, createdAt: at, updatedAt: at }
  return ok({ ...state, competencies: [...state.competencies, created] }, created)
}

export const updateCompetency = (state, id, input, ctx) => {
  if (!state.competencies.some((c) => c.id === id)) return fail('역량 항목을 찾을 수 없습니다.')
  const data = normalizeCompetency(input)
  const error = validateCompetency(state, data, id)
  if (error) return fail(error)
  const active = input.active === undefined ? true : Boolean(input.active)
  return ok({ ...state, competencies: replaceById(state.competencies, id, { ...data, active, updatedAt: ctx.now() }) })
}

// 직무가 비어 있으면 모든 직원, 있으면 그 직무의 직원만 평가한다
export const competenciesFor = (state, emp) =>
  state.competencies.filter((c) => c.active && (c.jobs.length === 0 || c.jobs.includes(emp.job)))

export const addCycle = (state, input, ctx) => {
  const name = clean(input.name)
  if (!name) return fail('회차 이름을 입력해 주세요.')
  if (state.cycles.some((c) => c.name === name)) return fail('같은 이름의 회차가 있습니다.')
  if (!isValidDate(input.startDate) || !isValidDate(input.endDate) || input.endDate < input.startDate) {
    return fail('평가 기간을 올바르게 입력해 주세요.')
  }
  const cycle = { id: ctx.newId(), name, startDate: input.startDate, endDate: input.endDate, status: '진행', createdAt: ctx.now(), updatedAt: ctx.now() }
  return ok({ ...state, cycles: [...state.cycles, cycle] }, cycle)
}

export const closeCycle = (state, id, ctx) => {
  const cycle = state.cycles.find((c) => c.id === id)
  if (!cycle) return fail('평가 회차를 찾을 수 없습니다.')
  if (cycle.status === '확정') return fail('이미 확정된 회차입니다.')
  return ok({ ...state, cycles: replaceById(state.cycles, id, { status: '확정', closedAt: ctx.now(), updatedAt: ctx.now() }) })
}

const validateScore = (state, entry, { allowClosed = false } = {}) => {
  const cycle = state.cycles.find((c) => c.id === entry.cycleId)
  const competency = state.competencies.find((c) => c.id === entry.competencyId)
  if (!cycle) return { error: '평가 회차를 선택해 주세요.' }
  if (cycle.status === '확정' && !allowClosed) return { error: '확정된 회차는 점수를 고칠 수 없습니다.' }
  if (!state.employees.some((e) => e.id === entry.employeeId)) return { error: '직원을 선택해 주세요.' }
  if (!competency) return { error: '역량 항목을 선택해 주세요.' }
  const score = toNumber(entry.score)
  if (!(Number.isInteger(score) && score >= 1 && score <= competency.scaleMax)) {
    return { error: `점수는 1~${competency.scaleMax} 사이의 정수로 입력해 주세요.` }
  }
  return { score }
}

export const saveScore = (state, entry, ctx) => {
  const { error, score } = validateScore(state, entry)
  if (error) return fail(error)
  const same = (r) => r.cycleId === entry.cycleId && r.employeeId === entry.employeeId && r.competencyId === entry.competencyId
  const existing = state.reviews.find(same)
  const comment = clean(entry.comment)
  if (existing) {
    const update = { score, comment, version: existing.version + 1, updatedAt: ctx.now() }
    return ok({ ...state, reviews: replaceById(state.reviews, existing.id, update) })
  }
  const at = ctx.now()
  const review = { id: ctx.newId(), ...entry, score, comment, version: 1, createdAt: at, updatedAt: at }
  return ok({ ...state, reviews: [...state.reviews, review] }, review)
}

const sameKey = (entry) => (r) => r.cycleId === entry.cycleId && r.employeeId === entry.employeeId && r.competencyId === entry.competencyId

// CMP-04: 확정한 회차는 바로 고치지 않고, 사유와 함께 새 버전을 남긴다. 이전 버전은 history에 그대로 둔다.
export const reviseScore = (state, entry, ctx) => {
  const cycle = state.cycles.find((c) => c.id === entry.cycleId)
  if (!cycle) return fail('평가 회차를 찾을 수 없습니다.')
  if (cycle.status !== '확정') return fail('진행 중인 회차는 점수·결과 화면에서 바로 고칩니다.')
  const existing = state.reviews.find(sameKey(entry))
  if (!existing) return fail('고칠 원래 점수가 없습니다.')
  const reason = clean(entry.reason)
  if (!reason) return fail('수정 사유를 입력해 주세요.')
  const { error, score } = validateScore(state, entry, { allowClosed: true })
  if (error) return fail(error)
  const at = ctx.now()
  const previous = {
    version: existing.version, score: existing.score, comment: existing.comment, savedAt: existing.updatedAt, replacedAt: at, reason,
  }
  const update = {
    score, comment: clean(entry.comment), version: existing.version + 1, updatedAt: at, history: [...(existing.history ?? []), previous],
  }
  return ok({ ...state, reviews: replaceById(state.reviews, existing.id, update) })
}

const average = (values) => (values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : null)

const diff = (now, before) => (now === null || before === null || before === undefined ? null : Math.round((now - before) * 10) / 10)

// 최근 회차부터. 각 회차의 평균과 바로 이전 회차 대비 변화
export const employeeResults = (state, employeeId) => {
  const mine = state.reviews.filter((r) => r.employeeId === employeeId)
  const cycles = state.cycles
    .filter((c) => mine.some((r) => r.cycleId === c.id))
    .toSorted((a, b) => a.startDate.localeCompare(b.startDate))
  const rows = cycles.map((cycle) => {
    const scores = mine
      .filter((r) => r.cycleId === cycle.id)
      .map((r) => ({
        competency: state.competencies.find((c) => c.id === r.competencyId),
        score: r.score,
        comment: r.comment,
        version: r.version,
        previous: r.history?.at(-1) ?? null,
      }))
    return { cycle, scores, average: average(scores.map((s) => s.score)) }
  })
  return rows
    .map((row, i) => {
      const prev = rows[i - 1]
      const scores = row.scores.map((s) => ({
        ...s, change: diff(s.score, prev?.scores.find((p) => p.competency?.id === s.competency?.id)?.score),
      }))
      return { ...row, scores, change: diff(row.average, prev?.average ?? null) }
    })
    .toReversed()
}

// 한 직원의 여러 역량 점수를 한 번에 저장한다. 하나라도 틀리면 아무것도 저장하지 않는다.
export const saveScores = (state, entries, ctx) => {
  const filled = entries.filter((e) => clean(String(e.score ?? '')) !== '')
  if (filled.length === 0) return fail('저장할 점수가 없습니다.')
  return filled.reduce((acc, entry) => {
    if (!acc.ok) return acc
    const result = saveScore(acc.state, entry, ctx)
    if (!result.ok) {
      const name = state.competencies.find((c) => c.id === entry.competencyId)?.name ?? ''
      return fail(name ? `${name}: ${result.error}` : result.error)
    }
    return ok(result.state, acc.value + 1)
  }, ok(state, 0))
}

// 회차별 직원 평균 (점수가 있는 직원만)
export const cycleSummary = (state, cycleId) => {
  const reviews = state.reviews.filter((r) => r.cycleId === cycleId)
  const ids = [...new Set(reviews.map((r) => r.employeeId))]
  return ids.map((employeeId) => {
    const scores = reviews.filter((r) => r.employeeId === employeeId).map((r) => r.score)
    return { employee: state.employees.find((e) => e.id === employeeId), count: scores.length, average: average(scores) }
  })
}
