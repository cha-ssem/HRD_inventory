import { describe, expect, it } from 'vitest'
import { reviewTables } from '../../src/domain/employeeReview.js'
import { baseState, employee } from './helpers.js'

const cycle = (n) => ({ id: `c${n}`, name: `${n}회`, startDate: `202${n}-01-01`, status: '확정' })
const score = (n, competencyId, value, extra = {}) => ({ id: `${n}${competencyId}`, cycleId: `c${n}`, employeeId: 'e1', competencyId, score: value, comment: '', version: 1, ...extra })
const state = (reviews) => ({
  ...baseState(), employees: [employee()], cycles: [cycle(1), cycle(2), cycle(3)],
  competencies: [{ id: 'k1', name: '품질', scaleMax: 5 }, { id: 'k2', name: '협업', scaleMax: 5 }], reviews,
})

describe('직원 상세의 역량 평가 표', () => {
  it('최근 두 회차를 오래된 것부터 나란히 놓고, 나머지는 따로 묶는다', () => {
    const tables = reviewTables(state([score(1, 'k1', 2), score(2, 'k1', 3), score(3, 'k1', 5)]), 'e1')
    expect(tables.map((t) => t.cycles.map((c) => c.cycle.name))).toEqual([['2회', '3회'], ['1회']])
    expect(tables[0].rows[0]).toMatchObject({ change: 2 })
    expect(tables[0].rows[0].scores.map((s) => s.score)).toEqual([3, 5])
  })
  it('한쪽 회차에만 있는 역량도 빠뜨리지 않는다', () => {
    const [first] = reviewTables(state([score(1, 'k1', 2), score(2, 'k2', 4)]), 'e1')
    expect(first.rows.map((r) => [r.competency.name, r.scores.map((s) => s?.score ?? null), r.change])).toEqual([
      ['협업', [null, 4], null], ['품질', [2, null], null],
    ])
  })
  it('의견과 수정 사유는 있는 것만 회차 이름과 함께 모은다', () => {
    const revised = score(2, 'k1', 4, { version: 2, comment: '좋아짐', history: [{ score: 3, reason: '이의 신청' }] })
    const [first] = reviewTables(state([score(1, 'k1', 2), revised]), 'e1')
    expect(first.rows[0].notes).toEqual([{ cycle: '2회', comment: '좋아짐', version: 2, previousScore: 3, reason: '이의 신청' }])
  })
  it('평가 기록이 없으면 빈 목록이다', () => {
    expect(reviewTables(state([]), 'e1')).toEqual([])
  })
})
