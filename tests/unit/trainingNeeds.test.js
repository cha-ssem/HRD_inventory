// 역량 차이 → 교육 추천 (src/domain/trainingNeeds.js, Step 6-1, CMP-06)
import { describe, expect, it } from 'vitest'
import { buildSampleState } from '../../src/data/sampleData.js'
import { addCourse, updateCourse } from '../../src/domain/courses.js'
import { stateProblem } from '../../src/domain/stateSchema.js'
import { isLowScore, peopleLowIn, trainingNeeds } from '../../src/domain/trainingNeeds.js'
import { fieldLabel, valueText } from '../../src/ui/conflictText.js'
import { loadAppsScript } from '../support/fakeGoogle.js'
import { baseState, employee, makeCtx } from './helpers.js'

const comp = (id, extra = {}) => ({ id, name: `역량${id}`, category: '공통', description: '', scaleMax: 5, jobs: [], active: true, ...extra })
const course = (id, competencyIds, extra = {}) => ({ id, title: `과정${id}`, category: '직무', method: '사내', hours: 4, mandatory: false, requiredHours: 0, targetDeptIds: [], active: true, competencyIds, ...extra })
const cycle = (id, endDate, status = '확정') => ({ id, name: `회차${id}`, startDate: `${endDate.slice(0, 8)}01`, endDate, status })
const review = (cycleId, employeeId, competencyId, score) => ({ id: `${cycleId}-${employeeId}-${competencyId}`, cycleId, employeeId, competencyId, score, comment: '비밀 의견', version: 1 })
const taken = (employeeId, courseId, date, extra = {}) => ({ id: `${employeeId}-${courseId}-${date}`, employeeId, courseId, date, hours: 4, completed: true, cancelled: false, ...extra })
const state = (extra = {}) => ({
  ...baseState(),
  employees: [employee({ id: 'a', empNo: 'A001', name: '가' }), employee({ id: 'b', empNo: 'A002', name: '나', deptId: 'd2' }), employee({ id: 'x', empNo: 'A003', name: '퇴', status: '퇴사', leaveDate: '2026-11-01' })],
  competencies: [comp('k1'), comp('k2')],
  courses: [course('c1', ['k1'])],
  cycles: [cycle('y1', '2026-06-30')],
  ...extra,
})
const personOf = (result, id) => result.people.find((p) => p.employee.id === id)

describe('교육과정과 역량 연결', () => {
  const input = { title: '새 과정', category: '직무', method: '사내', hours: '4' }
  it('고른 역량을 저장하고, 고르지 않으면 비워 둔다', () => {
    expect(addCourse(state(), { ...input, competencyIds: ['k1', 'k2'] }, makeCtx()).value.competencyIds).toEqual(['k1', 'k2'])
    expect(addCourse(state(), input, makeCtx()).value.competencyIds).toEqual([])
  })
  it('없는 역량은 거절한다', () => {
    expect(addCourse(state(), { ...input, competencyIds: ['none'] }, makeCtx()).error).toBe('키우는 역량을 다시 선택해 주세요.')
  })
  it('연결을 모두 풀 수 있고, 연결 항목 없이 고치면 원래 연결이 남는다', () => {
    const edit = (patch) => updateCourse(state(), 'c1', { ...input, ...patch }, makeCtx()).state.courses[0].competencyIds
    expect(edit({ competencyIds: [] })).toEqual([])
    expect(edit({})).toEqual(['k1'])
  })
  it('연결 항목이 없는 예전 데이터는 통과하고, 형식이 틀리면 알려 준다', () => {
    const { competencyIds, ...old } = course('c1', [])
    expect(stateProblem(state({ courses: [old] }))).toBe('')
    expect(trainingNeeds(state({ courses: [old], reviews: [review('y1', 'a', 'k1', 1)] })).competencies[0].courses).toEqual([])
    expect(stateProblem(state({ courses: [{ ...old, competencyIds: 'k1' }] }))).toBe('교육과정 1번째 항목: 키우는 역량(competencyIds)이 없거나 형식이 다릅니다.')
  })
  it('시트에 올렸다 받아도 연결이 그대로 남는다 (Apps Script 재배포 없이)', () => {
    const token = 'a'.repeat(32)
    const gs = loadAppsScript({ properties: { APP_TOKEN: token } })
    const record = { ...course('c1', ['k1']), updatedAt: 't1' }
    expect(gs.post({ action: 'push', token, records: { courses: [record] } }).accepted).toHaveLength(1)
    expect(gs.post({ action: 'pull', token, since: 0 }).records.courses).toEqual([record])
  })
  it('겹친 기록 안내에 역량 이름이 나온다', () => {
    expect(fieldLabel('competencyIds')).toBe('키우는 역량')
    expect(valueText(state(), 'competencyIds', ['k1', 'k2'])).toBe('역량k1, 역량k2')
    expect(valueText(state(), 'competencyIds', [])).toBe('(없음)')
  })
})

describe('낮은 점수', () => {
  it('척도의 절반 이하다', () => {
    expect([[2, 5], [3, 5], [1, 3], [2, 3], [5, 10], [6, 10]].map(([score, max]) => isLowScore(score, max))).toEqual([true, false, true, false, true, false])
  })
})

describe('어떤 평가를 쓰나', () => {
  it('직원마다 가장 최근에 확정한 회차만 쓴다', () => {
    const result = trainingNeeds(state({
      cycles: [cycle('y2', '2026-09-30'), cycle('y1', '2026-06-30'), cycle('y3', '2026-12-31', '진행')],
      reviews: [review('y1', 'a', 'k1', 1), review('y2', 'a', 'k1', 4), review('y3', 'a', 'k1', 1), review('y1', 'b', 'k1', 2)],
    }))
    expect(personOf(result, 'a')).toBeUndefined()
    expect(personOf(result, 'b').cycle.id).toBe('y1')
    expect(result.competencies.find((c) => c.competency.id === 'k1')).toMatchObject({ evaluated: 2, average: 3, lowCount: 1 })
  })
  it('확정한 평가가 없으면 비어 있다고 알린다', () => {
    const result = trainingNeeds(state({ cycles: [cycle('y1', '2026-06-30', '진행')], reviews: [review('y1', 'a', 'k1', 1)] }))
    expect(result).toEqual({ evaluated: 0, competencies: [], people: [] })
  })
  it('퇴사자, 사용 중지한 역량, 지금 직무와 맞지 않는 역량은 뺀다', () => {
    const result = trainingNeeds(state({
      competencies: [comp('k1', { active: false }), comp('k2', { jobs: ['검사'] }), comp('k3')],
      reviews: [review('y1', 'a', 'k1', 1), review('y1', 'a', 'k2', 1), review('y1', 'a', 'k3', 2), review('y1', 'x', 'k3', 1)],
    }))
    expect(result.people.map((p) => [p.employee.id, p.lows.map((l) => l.competency.id)])).toEqual([['a', ['k3']]])
    expect(result.competencies.map((c) => [c.competency.id, c.evaluated])).toEqual([['k3', 1]])
  })
})

describe('추천', () => {
  const low = [review('y1', 'a', 'k1', 2), review('y1', 'a', 'k2', 1), review('y1', 'b', 'k1', 1), review('y1', 'b', 'k2', 5)]
  it('낮은 역량이 많은 직원부터, 점수가 낮은 역량부터 보여 준다', () => {
    const { people } = trainingNeeds(state({ reviews: low }))
    expect(people.map((p) => [p.employee.id, p.lows.map((l) => [l.competency.id, l.score])])).toEqual([['a', [['k2', 1], ['k1', 2]]], ['b', [['k1', 1]]]])
  })
  it('연결된 과정이 없으면 추천이 비어 있다', () => {
    const { people, competencies } = trainingNeeds(state({ reviews: low }))
    expect(people[0].lows[0].courses).toEqual([])
    expect(competencies.find((c) => c.competency.id === 'k2').courses).toEqual([])
  })
  it('사용 중지한 과정과 대상 부서가 아닌 과정은 추천하지 않는다', () => {
    const result = trainingNeeds(state({ reviews: low, courses: [course('c1', ['k1'], { active: false }), course('c2', ['k1'], { targetDeptIds: ['d2'] })] }))
    expect(personOf(result, 'a').lows.find((l) => l.competency.id === 'k1').courses).toEqual([])
    expect(personOf(result, 'b').lows[0].courses).toEqual([{ id: 'c2', title: '과정c2', done: false }])
    expect(result.competencies.find((c) => c.competency.id === 'k1').courses).toEqual(['과정c2'])
  })
  it('평가가 끝난 뒤에 이수한 과정만 이수함으로 표시한다', () => {
    const doneWith = (enrollments) => personOf(trainingNeeds(state({ reviews: low, enrollments })), 'b').lows[0].courses[0].done
    expect(doneWith([taken('b', 'c1', '2026-07-01')])).toBe(true)
    expect(doneWith([taken('b', 'c1', '2026-06-30')])).toBe(false)
    expect(doneWith([taken('b', 'c1', '2026-07-01', { cancelled: true }), taken('b', 'c1', '2026-07-02', { completed: false }), taken('a', 'c1', '2026-07-03')])).toBe(false)
  })
  it('역량 요약은 낮은 인원이 많은 순서이고, 평가 의견은 담지 않는다', () => {
    const result = trainingNeeds(state({ reviews: low }))
    expect(result.competencies.map((c) => [c.competency.id, c.lowCount])).toEqual([['k1', 2], ['k2', 1]])
    expect(JSON.stringify(result)).not.toContain('비밀 의견')
  })
})

describe('샘플 데이터', () => {
  it('추천, 이수함, 맞는 과정 없음이 모두 보인다', () => {
    const { people, evaluated } = trainingNeeds(buildSampleState('2026-12-24'))
    const lows = people.flatMap((p) => p.lows)
    expect(evaluated).toBeGreaterThan(20)
    expect(lows.some((l) => l.courses.some((c) => !c.done))).toBe(true)
    expect(lows.some((l) => l.courses.some((c) => c.done))).toBe(true)
    expect(lows.some((l) => l.courses.length === 0)).toBe(true)
  })
})

describe('역량별로 낮은 직원 (peopleLowIn)', () => {
  const courses = [course('c1', ['k1']), course('c2', ['k1'], { targetDeptIds: ['d1'] })]
  const reviews = [review('y1', 'a', 'k1', 2), review('y1', 'a', 'k2', 1), review('y1', 'b', 'k1', 1)]
  const input = state({ courses, reviews, enrollments: [taken('a', 'c1', '2026-08-01')] })
  const rows = peopleLowIn(input, trainingNeeds(input).people, 'k1')

  it('점수가 낮은 직원부터, 그 역량의 점수만 담는다', () => {
    expect(rows.map((r) => [r.employee.id, r.score])).toEqual([['b', 1], ['a', 2]])
    expect(peopleLowIn(input, trainingNeeds(input).people, 'k2').map((r) => r.employee.id)).toEqual(['a'])
  })
  it('이미 이수한 과정과 부서가 달라 대상이 아닌 과정을 알려 준다', () => {
    expect(rows.map(({ done, notTarget }) => ({ done, notTarget }))).toEqual([
      { done: [], notTarget: ['과정c2'] }, { done: ['과정c1'], notTarget: [] },
    ])
  })
  it('낮은 직원이 없으면 빈 목록이다', () => {
    expect(peopleLowIn(input, [], 'k1')).toEqual([])
  })
})
