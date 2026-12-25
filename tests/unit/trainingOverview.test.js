// 교육 추천·전후 비교: 역량마다 한 줄 (src/domain/trainingOverview.js)
import { describe, expect, it } from 'vitest'
import { buildSampleState } from '../../src/data/sampleData.js'
import { pickCycles, trainingComparison } from '../../src/domain/trainingComparison.js'
import { trainingNeeds } from '../../src/domain/trainingNeeds.js'
import { trainingOverview } from '../../src/domain/trainingOverview.js'

const sample = buildSampleState('2026-12-25')
const { before, after } = pickCycles(sample)

describe('역량마다 추천과 전후 비교를 한 줄로', () => {
  it('두 계산과 값이 같고, 낮은 인원이 많은 역량부터 나온다', () => {
    const { rows, people, evaluated } = trainingOverview(sample)
    const needs = trainingNeeds(sample)
    expect({ people, evaluated }).toEqual({ people: needs.people, evaluated: needs.evaluated })
    expect(rows.map((r) => [r.competency.id, r.average, r.lowCount])).toEqual(needs.competencies.map((r) => [r.competency.id, r.average, r.lowCount]))
    const compared = trainingComparison(sample, before.id, after.id)
    for (const row of rows) expect(row.comparison).toEqual(compared.find((c) => c.competency.id === row.competency.id))
  })
  it('비교할 회차가 모자라도 추천은 나온다', () => {
    const one = { ...sample, cycles: sample.cycles.filter((c) => c.id !== before.id) }
    const result = trainingOverview(one)
    expect(result.cycles).toBeNull()
    expect(result.rows).toHaveLength(6)
    expect(result.rows.every((r) => r.comparison === null)).toBe(true)
  })
  it('사용 중지한 과정은 추천에서 빼고 따로 담는다', () => {
    const title = trainingOverview(sample).rows[0].courses[0]
    const stopped = { ...sample, courses: sample.courses.map((c) => (c.title === title ? { ...c, active: false } : c)) }
    const row = trainingOverview(stopped).rows[0]
    expect(row.courses).not.toContain(title)
    expect(row.stopped).toEqual([title])
  })
  it('최근 평가가 없는 역량은 맨 아래에 남는다', () => {
    const added = { ...sample, competencies: [{ id: 'new', name: '새 역량', scaleMax: 5, jobs: [], active: true }, ...sample.competencies] }
    expect(trainingOverview(added).rows.at(-1)).toMatchObject({ competency: { id: 'new' }, average: null, evaluated: 0 })
  })
})
