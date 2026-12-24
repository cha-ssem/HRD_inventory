import { describe, expect, it } from 'vitest'
import {
  addCompetency, addCycle, closeCycle, employeeResults, saveScore, updateCompetency,
} from '../../src/domain/reviews.js'
import { baseState, employee, makeCtx } from './helpers.js'

const comp = { name: ' 품질 의식 ', category: '공통', description: '불량을 줄이려는 태도', scaleMax: '5', jobs: '조립, 검사' }

describe('역량 항목 (CMP-01, 02)', () => {
  it('항목을 추가하고 대상 직무를 쉼표로 나눈다', () => {
    const result = addCompetency(baseState(), comp, makeCtx('k'))
    expect(result.value).toMatchObject({ id: 'k-1', name: '품질 의식', scaleMax: 5, jobs: ['조립', '검사'], active: true })
  })

  it.each([
    [{ name: '' }, '역량 이름을 입력해 주세요.'],
    [{ category: '기타' }, '분류를 목록에서 선택해 주세요.'],
    [{ scaleMax: '2' }, '평가 척도는 3~10점 사이로 입력해 주세요.'],
  ])('잘못된 입력 %o 은 거절한다', (patch, message) => {
    expect(addCompetency(baseState(), { ...comp, ...patch }, makeCtx()).error).toBe(message)
  })

  it('이름이 겹치면 거절하고, 수정할 수 있다', () => {
    const state = addCompetency(baseState(), comp, makeCtx('k')).state
    expect(addCompetency(state, comp, makeCtx()).error).toBe('같은 이름의 역량이 있습니다.')
    expect(updateCompetency(state, 'k-1', { ...comp, jobs: '', active: false }, makeCtx()).state.competencies[0]).toMatchObject({ jobs: [], active: false })
    expect(updateCompetency(state, 'x', comp, makeCtx()).error).toBe('역량 항목을 찾을 수 없습니다.')
    expect(updateCompetency(state, 'k-1', { ...comp, name: '' }, makeCtx()).error).toBe('역량 이름을 입력해 주세요.')
  })
})

const ready = () => {
  const ctx = makeCtx('k')
  const withComp = addCompetency({ ...baseState(), employees: [employee()] }, comp, ctx).state
  const withComp2 = addCompetency(withComp, { ...comp, name: '안전 수칙', jobs: '' }, ctx).state
  return addCycle(withComp2, { name: '2026 상반기', startDate: '2026-06-01', endDate: '2026-06-30' }, makeCtx('y')).state
}

describe('평가 회차와 점수 (CMP-03, 04)', () => {
  it('회차를 만들고 기간·이름을 확인한다', () => {
    expect(ready().cycles[0]).toMatchObject({ id: 'y-1', status: '진행' })
    expect(addCycle(ready(), { name: '2026 상반기', startDate: '2026-06-01', endDate: '2026-06-30' }, makeCtx()).error).toBe('같은 이름의 회차가 있습니다.')
    expect(addCycle(ready(), { name: '', startDate: '2026-06-01', endDate: '2026-06-30' }, makeCtx()).error).toBe('회차 이름을 입력해 주세요.')
    expect(addCycle(ready(), { name: 'b', startDate: '2026-07-01', endDate: '2026-06-30' }, makeCtx()).error).toBe('평가 기간을 올바르게 입력해 주세요.')
  })

  it('점수를 저장하고, 다시 저장하면 버전이 오른다', () => {
    const entry = { cycleId: 'y-1', employeeId: 'e1', competencyId: 'k-1', score: '4', comment: ' 꼼꼼함 ' }
    const first = saveScore(ready(), entry, makeCtx('r'))
    expect(first.state.reviews[0]).toMatchObject({ score: 4, comment: '꼼꼼함', version: 1 })
    const second = saveScore(first.state, { ...entry, score: '5' }, makeCtx('s'))
    expect(second.state.reviews).toHaveLength(1)
    expect(second.state.reviews[0]).toMatchObject({ id: 'r-1', score: 5, version: 2 })
  })

  it.each([
    [{ cycleId: 'x' }, '평가 회차를 선택해 주세요.'],
    [{ employeeId: 'x' }, '직원을 선택해 주세요.'],
    [{ competencyId: 'x' }, '역량 항목을 선택해 주세요.'],
    [{ score: '6' }, '점수는 1~5 사이의 정수로 입력해 주세요.'],
    [{ score: '2.5' }, '점수는 1~5 사이의 정수로 입력해 주세요.'],
  ])('잘못된 입력 %o 은 거절한다', (patch, message) => {
    const entry = { cycleId: 'y-1', employeeId: 'e1', competencyId: 'k-1', score: '4', comment: '' }
    expect(saveScore(ready(), { ...entry, ...patch }, makeCtx()).error).toBe(message)
  })

  it('확정한 회차는 점수를 고칠 수 없고, 다시 확정할 수 없다', () => {
    const closed = closeCycle(ready(), 'y-1', makeCtx())
    expect(closed.state.cycles[0]).toMatchObject({ status: '확정', closedAt: '2026-12-24T09:00:00.000Z' })
    const entry = { cycleId: 'y-1', employeeId: 'e1', competencyId: 'k-1', score: '4', comment: '' }
    expect(saveScore(closed.state, entry, makeCtx()).error).toBe('확정된 회차는 점수를 고칠 수 없습니다.')
    expect(closeCycle(closed.state, 'y-1', makeCtx()).error).toBe('이미 확정된 회차입니다.')
    expect(closeCycle(ready(), 'x', makeCtx()).error).toBe('평가 회차를 찾을 수 없습니다.')
  })
})

describe('직원별 결과 (CMP-05)', () => {
  it('회차별 평균과 지난 회차 대비 변화를 보여 준다', () => {
    const ctx = makeCtx('r')
    const base = addCycle(ready(), { name: '2026 하반기', startDate: '2026-12-01', endDate: '2026-12-31' }, makeCtx('z')).state
    const scores = [['y-1', 'k-1', 3], ['y-1', 'k-2', 4], ['z-1', 'k-1', 5]]
    const state = scores.reduce((s, [cycleId, competencyId, score]) =>
      saveScore(s, { cycleId, employeeId: 'e1', competencyId, score: String(score), comment: '' }, ctx).state, base)
    const results = employeeResults(state, 'e1')
    expect(results.map((r) => r.cycle.id)).toEqual(['z-1', 'y-1'])
    expect(results[1]).toMatchObject({ average: 3.5 })
    expect(results[0]).toMatchObject({ average: 5, change: 1.5 })
    expect(results[0].scores[0]).toMatchObject({ competency: { id: 'k-1' }, score: 5, change: 2 })
    expect(employeeResults(state, 'nobody')).toEqual([])
  })
})

describe('여러 점수 저장과 회차 요약', () => {
  it('빈 칸은 건너뛰고, 틀린 점수가 하나라도 있으면 아무것도 저장하지 않는다', async () => {
    const { saveScores, cycleSummary } = await import('../../src/domain/reviews.js')
    const entries = [
      { cycleId: 'y-1', employeeId: 'e1', competencyId: 'k-1', score: '4', comment: '' },
      { cycleId: 'y-1', employeeId: 'e1', competencyId: 'k-2', score: '', comment: '' },
    ]
    const result = saveScores(ready(), entries, makeCtx('r'))
    expect(result.value).toBe(1)
    expect(cycleSummary(result.state, 'y-1')).toEqual([{ employee: expect.objectContaining({ id: 'e1' }), count: 1, average: 4 }])
    const bad = saveScores(ready(), [entries[0], { ...entries[1], score: '9' }], makeCtx())
    expect(bad.error).toBe('안전 수칙: 점수는 1~5 사이의 정수로 입력해 주세요.')
    expect(saveScores(ready(), [entries[1]], makeCtx()).error).toBe('저장할 점수가 없습니다.')
    expect(saveScores(ready(), [{ ...entries[0], competencyId: 'zz' }], makeCtx()).error).toBe('역량 항목을 선택해 주세요.')
  })
})
