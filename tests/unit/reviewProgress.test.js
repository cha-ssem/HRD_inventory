import { describe, expect, it } from 'vitest'
import { nextToScore, scoreList, scoreProgress } from '../../src/domain/reviewProgress.js'
import { baseState, employee } from './helpers.js'

const comp = (id, jobs = [], active = true) => ({ id, name: id, jobs, active, scaleMax: 5 })
const review = (employeeId, competencyId, cycleId = 'c1') => ({ id: `${employeeId}${competencyId}${cycleId}`, employeeId, competencyId, cycleId, score: 3 })
const state = {
  ...baseState(),
  employees: [
    employee({ id: 'e1' }), employee({ id: 'e2', deptId: 'd2', job: '검사' }), employee({ id: 'e3' }),
    employee({ id: 'e4', deptId: 'd2' }), employee({ id: 'e5', status: '퇴사' }),
  ],
  competencies: [comp('k1'), comp('k2', ['검사']), comp('k3', [], false)],
  cycles: [{ id: 'c1' }, { id: 'c0' }],
  reviews: [review('e1', 'k1'), review('e2', 'k1'), review('e3', 'k1', 'c0'), review('e4', 'k3')],
}
const statuses = (s, options) => scoreProgress(s, 'c1', options).rows.map((r) => [r.employee.id, r.status])

describe('점수 입력 진행', () => {
  it('직무에 맞는 사용 중인 역량을 모두 넣어야 완료이고, 퇴사자는 뺀다', () => {
    expect(statuses(state)).toEqual([['e1', '완료'], ['e2', '일부'], ['e3', '미입력'], ['e4', '미입력']])
    expect(scoreProgress(state, 'c1')).toMatchObject({ done: 1, total: 4 })
  })
  it('부서로 거르면 그 부서만 센다', () => {
    expect(scoreProgress(state, 'c1', { deptId: 'd2' })).toMatchObject({ done: 0, total: 2 })
  })
  it('맞는 역량이 없는 직원은 대상 인원에 넣지 않는다', () => {
    const only = { ...state, competencies: [comp('k2', ['검사'])] }
    expect(statuses(only)[0]).toEqual(['e1', '항목 없음'])
    expect(scoreProgress(only, 'c1')).toMatchObject({ done: 0, total: 1 })
  })
  it('다음 직원은 목록 순서로 찾고, 끝까지 가면 앞으로 돌아온다', () => {
    expect(nextToScore(state, 'c1', 'e1')?.id).toBe('e2')
    expect(nextToScore(state, 'c1', 'e4')?.id).toBe('e2')
    expect(nextToScore(state, 'c1', 'e2', { deptId: 'd2' })?.id).toBe('e4')
  })
  it('지금 직원 말고 남은 사람이 없으면 없다고 한다', () => {
    expect(nextToScore({ ...state, employees: state.employees.slice(0, 2) }, 'c1', 'e2')).toBe(null)
  })
})

describe('점수·결과 목록', () => {
  const scored = {
    ...state,
    reviews: [...state.reviews.map((r) => (r.employeeId === 'e2' ? { ...r, score: 5 } : r)), review('e5', 'k1'), review('없는 직원', 'k1')],
  }
  const list = (options) => scoreList(scored, 'c1', options)
  const ids = (options) => list(options).map((r) => r.employee.id)
  it('상태와 평균을 함께 보여 주고, 점수가 없으면 평균은 비운다', () => {
    expect(list().map((r) => [r.employee.id, r.status, r.average])).toEqual([
      ['e1', '완료', 3], ['e2', '일부', 5], ['e3', '미입력', null], ['e4', '미입력', 3], ['e5', '퇴사', 3],
    ])
  })
  it('퇴사자는 그 회차에 점수가 있을 때만 나온다', () => {
    expect(scoreList(scored, 'c0').map((r) => r.employee.id)).not.toContain('e5')
  })
  it('부서와 상태로 거른다', () => {
    expect(ids({ deptId: 'd2' })).toEqual(['e2', 'e4'])
    expect(ids({ status: '미입력' })).toEqual(['e3', 'e4'])
  })
  it('평균순으로 놓되 점수가 없는 직원은 늘 맨 아래다', () => {
    expect(ids({ sort: 'high' })).toEqual(['e2', 'e1', 'e4', 'e5', 'e3'])
    expect(ids({ sort: 'low' })).toEqual(['e1', 'e4', 'e5', 'e2', 'e3'])
  })
})
