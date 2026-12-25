// 교육 전후 점수 비교 (src/domain/trainingComparison.js, Step 6-3)
import { describe, expect, it } from 'vitest'
import { buildSampleState } from '../../src/data/sampleData.js'
import { pickCycles, trainingComparison } from '../../src/domain/trainingComparison.js'
import { baseState, employee } from './helpers.js'

const comp = (id, extra = {}) => ({ id, name: `역량${id}`, category: '공통', description: '', scaleMax: 5, jobs: [], active: true, ...extra })
const course = (id, competencyIds, extra = {}) => ({ id, title: `과정${id}`, targetDeptIds: [], active: true, competencyIds, ...extra })
const cycle = (id, startDate, endDate, status = '확정') => ({ id, name: `회차${id}`, startDate, endDate, status })
const H1 = cycle('h1', '2026-06-01', '2026-06-30')
const H2 = cycle('h2', '2026-12-01', '2026-12-31')
const scores = (employeeId, before, after, competencyId = 'k1') => [['h1', before], ['h2', after]]
  .filter(([, score]) => score !== null)
  .map(([cycleId, score]) => ({ id: `${cycleId}-${employeeId}-${competencyId}`, cycleId, employeeId, competencyId, score, comment: '비밀 의견', version: 1 }))
const took = (employeeId, date, extra = {}) => ({ id: `${employeeId}-${date}`, employeeId, courseId: 'c1', date, hours: 4, completed: true, cancelled: false, ...extra })

const T = ['t1', 't2', 't3', 't4', 't5']
const N = ['n1', 'n2', 'n3', 'n4', 'n5']
const state = (extra = {}) => ({
  ...baseState(),
  employees: [...T, ...N].map((id) => employee({ id, empNo: id, name: `이름${id}` })),
  competencies: [comp('k1')],
  courses: [course('c1', ['k1'])],
  cycles: [H1, H2],
  reviews: [...T.flatMap((id) => scores(id, 2, 4)), ...N.flatMap((id) => scores(id, 3, 3))],
  enrollments: T.map((id) => took(id, '2026-09-01')),
  ...extra,
})
const first = (extra) => trainingComparison(state(extra), 'h1', 'h2')[0]

describe('두 회차 고르기', () => {
  it('확정한 회차가 두 개보다 적으면 고를 수 없다', () => {
    expect(pickCycles(state({ cycles: [H1] }))).toBeNull()
    expect(pickCycles(state({ cycles: [H1, { ...H2, status: '진행' }] }))).toBeNull()
  })
  it('처음에는 가장 최근에 확정한 두 회차를 고른다 (만든 순서와 무관)', () => {
    const h0 = cycle('h0', '2025-12-01', '2025-12-31')
    const picked = pickCycles(state({ cycles: [H2, h0, H1] }))
    expect([picked.before.id, picked.after.id]).toEqual(['h1', 'h2'])
    expect(picked.befores.map((c) => c.id)).toEqual(['h0', 'h1'])
  })
  it('전 회차보다 뒤에 시작한 회차만 후 회차로 고를 수 있고, 맞지 않으면 가장 최근 것으로 바꾼다', () => {
    const h0 = cycle('h0', '2025-12-01', '2025-12-31')
    const cycles = [h0, H1, H2]
    expect(pickCycles(state({ cycles }), 'h0', 'h1')).toMatchObject({ before: { id: 'h0' }, after: { id: 'h1' } })
    expect(pickCycles(state({ cycles }), 'h1', 'h0')).toMatchObject({ before: { id: 'h1' }, after: { id: 'h2' } })
    expect(pickCycles(state({ cycles }), 'h1').afters.map((c) => c.id)).toEqual(['h2'])
  })
  it('기간이 겹치는 회차끼리는 비교하지 않는다', () => {
    expect(pickCycles(state({ cycles: [H1, cycle('o', '2026-06-15', '2026-07-15')] }))).toBeNull()
  })
})

describe('들은 직원과 듣지 않은 직원', () => {
  it('양쪽의 전후 평균과 변화, 변화 차이를 계산한다', () => {
    expect(first()).toMatchObject({
      courses: ['과정c1'], comparable: true, excluded: 0, gap: 2,
      trained: { count: 5, before: 2, after: 4, change: 2 }, others: { count: 5, before: 3, after: 3, change: 0 },
    })
  })
  it('화면에 보이는 평균끼리 뺀 값과 변화가 같다', () => {
    const reviews = [...T.flatMap((id, i) => scores(id, i < 1 ? 3 : 2, i < 3 ? 4 : 3)), ...N.flatMap((id) => scores(id, 3, 3))]
    expect(first({ reviews }).trained).toEqual({ count: 5, before: 2.2, after: 3.6, change: 1.4 })
  })
  it.each([
    ['전 회차 마지막 날', '2026-06-30', 4, 1],
    ['전 회차 다음 날', '2026-07-01', 5, 0],
    ['후 회차 전날', '2026-11-30', 5, 0],
    ['후 회차 첫날', '2026-12-01', 4, 1],
  ])('%s에 이수', (_, date, trained, excluded) => {
    const row = first({ enrollments: [...T.slice(1).map((id) => took(id, '2026-09-01')), took('t1', date)] })
    expect([row.trained.count, row.others.count, row.excluded]).toEqual([trained, 5, excluded])
  })
  it('사이에 들었어도 평가 기간 중에 또 이수했으면 뺀다', () => {
    const row = first({ enrollments: [...T.map((id) => took(id, '2026-09-01')), took('t1', '2026-12-10')] })
    expect([row.trained.count, row.excluded]).toEqual([4, 1])
  })
  it('두 회차보다 앞이나 뒤에 들은 교육은 듣지 않은 것으로 본다', () => {
    const row = first({ enrollments: [took('t1', '2026-05-31'), took('t2', '2027-01-01')] })
    expect([row.trained.count, row.others.count, row.excluded]).toEqual([0, 10, 0])
  })
  it('취소한 기록, 미이수, 다른 역량의 과정은 세지 않는다', () => {
    const enrollments = [took('t1', '2026-09-01', { cancelled: true }), took('t2', '2026-09-01', { completed: false }), took('t3', '2026-09-01', { courseId: 'c2' })]
    expect(first({ courses: [course('c1', ['k1']), course('c2', [])], enrollments }).trained.count).toBe(0)
  })
  it('두 회차에 모두 점수가 있는 직원만 센다', () => {
    const reviews = [...scores('t1', 2, null), ...scores('n1', null, 4), ...T.slice(1).flatMap((id) => scores(id, 2, 4)), ...N.slice(1).flatMap((id) => scores(id, 3, 3))]
    const row = first({ reviews })
    expect([row.trained.count, row.others.count]).toEqual([4, 4])
  })
  it('같은 과정을 여러 번 들어도 한 명으로 센다', () => {
    expect(first({ enrollments: [...T.map((id) => took(id, '2026-09-01')), took('t1', '2026-10-01')] }).trained.count).toBe(5)
  })
})

describe('비교할 수 없을 때', () => {
  it('어느 한쪽이라도 5명보다 적으면 평균을 내지 않고 인원만 알린다', () => {
    const row = first({ enrollments: T.slice(1).map((id) => took(id, '2026-09-01')) })
    expect(row).toMatchObject({ comparable: false, gap: null, trained: { count: 4, before: null, after: null, change: null }, others: { count: 6, before: null, after: null, change: null } })
    expect(first({ enrollments: [...T, 'n1'].map((id) => took(id, '2026-09-01')) }).comparable).toBe(false)
  })
  it('연결된 과정이 없으면 과정이 비어 있다', () => {
    expect(first({ courses: [course('c1', [])] })).toMatchObject({ courses: [], comparable: false })
  })
  it('사용을 중지한 역량은 빼고, 사용을 중지한 과정의 이수는 센다', () => {
    expect(trainingComparison(state({ competencies: [comp('k1', { active: false })] }), 'h1', 'h2')).toEqual([])
    expect(first({ courses: [course('c1', ['k1'], { active: false })] }).trained.count).toBe(5)
  })
  it('비교할 수 있는 역량이 위에 온다', () => {
    const rows = trainingComparison(state({ competencies: [comp('k0'), comp('k1')] }), 'h1', 'h2')
    expect(rows.map((r) => r.competency.id)).toEqual(['k1', 'k0'])
  })
})

describe('개인정보와 샘플', () => {
  it('결과에 직원 이름과 의견이 없고, 원래 데이터를 바꾸지 않는다', () => {
    const s = state()
    const copy = structuredClone(s)
    const text = JSON.stringify(trainingComparison(s, 'h1', 'h2'))
    expect(text).not.toMatch(/이름t1|비밀 의견|employee/)
    expect(s).toEqual(copy)
  })
  it('샘플에서 안전 수칙 준수와 팀 운영을 비교할 수 있다', () => {
    const s = buildSampleState('2026-12-25')
    const { before, after } = pickCycles(s)
    expect([before.name, after.name]).toEqual(['2025 하반기', '2026 상반기'])
    expect(trainingComparison(s, before.id, after.id).filter((r) => r.comparable).map((r) => [r.competency.name, r.trained.count, r.others.count]))
      .toEqual([['안전 수칙 준수', 10, 17], ['팀 운영', 9, 18]])
  })
})
