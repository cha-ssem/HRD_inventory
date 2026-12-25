// Step 1 점검 「낮음」 2건: EDU-05 직원별 연간 교육 시간, CMP-04 확정 후 수정본
import { describe, expect, it } from 'vitest'
import { employeeTraining } from '../../src/domain/employeeTraining.js'
import { addCompetency, addCycle, closeCycle, employeeResults, reviseScore, saveScore } from '../../src/domain/reviews.js'
import { baseState, employee, makeCtx } from './helpers.js'

const LATER = { newId: () => 'z', now: () => '2026-12-25T09:00:00.000Z' }

describe('EDU-05 직원별 연간 교육 시간', () => {
  const enr = (id, date, hours, extra = {}) => ({ id, employeeId: 'e1', courseId: 'c1', date, hours, completed: true, cancelled: false, ...extra })
  const state = {
    ...baseState(),
    employees: [employee()],
    courses: [
      { id: 'c1', title: '안전', hours: 2, mandatory: true, requiredHours: 4, targetDeptIds: [], active: true },
      { id: 'c2', title: '성희롱 예방', hours: 1, mandatory: true, requiredHours: 1, targetDeptIds: [], active: true },
      { id: 'c3', title: '품질 대상', hours: 1, mandatory: true, requiredHours: 1, targetDeptIds: ['d2'], active: true },
    ],
    enrollments: [
      enr('r1', '2026-03-02', 2), enr('r2', '2026-09-01', 1.5),
      enr('r3', '2026-10-01', 8, { cancelled: true }), enr('r4', '2026-11-01', 3, { completed: false }),
      enr('r5', '2025-05-01', 6), enr('r6', '2024-05-01', 1),
    ],
  }

  it('올해와 지난 2년의 이수 시간·건수를 최근 해부터 보여 준다 (취소·미이수 제외)', () => {
    expect(employeeTraining(state, 'e1', 2026).years).toEqual([
      { year: 2026, hours: 3.5, count: 2 },
      { year: 2025, hours: 6, count: 1 },
      { year: 2024, hours: 1, count: 1 },
    ])
  })
  it('올해 못 마친 의무교육을 이수 시간과 함께 보여 준다 (대상 부서가 아니면 제외)', () => {
    expect(employeeTraining(state, 'e1', 2026).mandatoryIncomplete).toEqual([
      { courseId: 'c1', title: '안전', done: 3.5, required: 4 },
      { courseId: 'c2', title: '성희롱 예방', done: 0, required: 1 },
    ])
  })
  it('없는 직원이면 null', () => {
    expect(employeeTraining(state, 'x', 2026)).toBeNull()
  })
})

describe('CMP-04 확정 후 수정본', () => {
  const ready = () => {
    const ctx = makeCtx()
    const s0 = { ...baseState(), employees: [employee()] }
    const s1 = addCompetency(s0, { name: '품질', category: '공통', scaleMax: 5 }, ctx).state
    const s2 = addCycle(s1, { name: '2026 상반기', startDate: '2026-01-01', endDate: '2026-06-30' }, ctx).state
    const s3 = saveScore(s2, { cycleId: 'id-2', employeeId: 'e1', competencyId: 'id-1', score: 3, comment: '보통' }, ctx).state
    return closeCycle(s3, 'id-2', ctx).state
  }
  const entry = (extra = {}) => ({ cycleId: 'id-2', employeeId: 'e1', competencyId: 'id-1', score: 4, comment: '재검토', reason: '자료 누락 확인', ...extra })

  it('확정 회차의 점수를 새 버전으로 고치고, 이전 버전과 사유를 남긴다', () => {
    const result = reviseScore(ready(), entry(), LATER)
    expect(result.ok).toBe(true)
    const review = result.state.reviews[0]
    expect(review).toMatchObject({ score: 4, comment: '재검토', version: 2, updatedAt: '2026-12-25T09:00:00.000Z' })
    expect(review.history).toEqual([
      { version: 1, score: 3, comment: '보통', savedAt: '2026-12-24T09:00:00.000Z', replacedAt: '2026-12-25T09:00:00.000Z', reason: '자료 누락 확인' },
    ])
    const twice = reviseScore(result.state, entry({ score: 5, reason: '이의 신청 반영' }), LATER).state.reviews[0]
    expect(twice.version).toBe(3)
    expect(twice.history.map((h) => h.version)).toEqual([1, 2])
  })
  it('사유가 없거나, 확정 전이거나, 원래 점수가 없거나, 점수가 틀리면 거절한다', () => {
    expect(reviseScore(ready(), entry({ reason: ' ' }), LATER).error).toBe('수정 사유를 입력해 주세요.')
    expect(reviseScore(ready(), entry({ score: 9 }), LATER).error).toBe('점수는 1~5 사이의 정수로 입력해 주세요.')
    expect(reviseScore(ready(), entry({ employeeId: 'x' }), LATER).error).toBe('고칠 원래 점수가 없습니다.')
    expect(reviseScore(ready(), entry({ cycleId: 'x' }), LATER).error).toBe('평가 회차를 찾을 수 없습니다.')
    const open = { ...ready(), cycles: ready().cycles.map((c) => ({ ...c, status: '진행' })) }
    expect(reviseScore(open, entry(), LATER).error).toBe('진행 중인 회차는 점수·결과 화면에서 바로 고칩니다.')
  })
  it('직원 결과에 수정 횟수와 이전 점수가 함께 나온다', () => {
    const revised = reviseScore(ready(), entry(), LATER).state
    expect(employeeResults(revised, 'e1')[0].scores[0]).toMatchObject({ score: 4, version: 2, previous: { score: 3, reason: '자료 누락 확인' } })
    expect(employeeResults(ready(), 'e1')[0].scores[0]).toMatchObject({ version: 1, previous: null })
  })
})
