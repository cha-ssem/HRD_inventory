// 부서 현황 첫 화면의 비교 (src/domain/departmentCompare.js)
import { describe, expect, it } from 'vitest'
import { buildSampleState } from '../../src/data/sampleData.js'
import { departmentComparison, lowestRateIds } from '../../src/domain/departmentCompare.js'
import { departmentDetail, departmentOverview } from '../../src/domain/departmentStatus.js'
import { makeCtx, baseState, employee } from './helpers.js'

const TODAY = '2026-12-24'
const row = (id, rate) => ({ dept: { id }, mandatory: { rate } })
const attend = (id, employeeId, date, type, extra = {}) => ({ id, employeeId, date, type, cancelled: false, ...extra })
const done = (id, employeeId, courseId, hours) => ({ id, employeeId, courseId, date: '2026-05-01', hours, completed: true, cancelled: false })
const course = (id) => ({ id, title: id, active: true, mandatory: true, requiredHours: 2, targetDeptIds: [], hours: 2 })
const state = () => ({
  ...baseState(),
  employees: [employee({ id: 'a', empNo: 'A1', name: '가' }), employee({ id: 'b', empNo: 'A2', name: '나' }), employee({ id: 'q', empNo: 'A3', name: '품', deptId: 'd2' })],
  courses: [course('c1'), course('c2')],
  enrollments: [done('1', 'a', 'c1', 2), done('2', 'a', 'c2', 2), done('3', 'q', 'c1', 3)],
  attendance: [attend('1', 'a', '2026-12-02', '지각'), attend('2', 'b', '2026-12-03', '결근'), attend('3', 'q', '2026-10-05', '조퇴'), attend('4', 'q', '2026-10-06', '출장'), attend('5', 'q', '2026-10-07', '지각', { cancelled: true })],
})

describe('회사 전체 값', () => {
  it('부서 행을 더한 값이고, 비율은 평균이 아니라 인원으로 다시 계산한다', () => {
    const { total } = departmentComparison(state(), TODAY)
    expect(total).toMatchObject({ headcount: 3, suspended: 0, leaveToday: 0, perPerson: 2.3, mandatory: { done: 3, targets: 6, rate: 50 } })
    expect(departmentDetail(state(), 'd1', TODAY).total).toEqual(total)
  })
  it('직원이 없어도 계산된다', () => {
    const { total, missing } = departmentComparison(baseState(), TODAY)
    expect(total).toMatchObject({ headcount: 0, perPerson: 0, mandatory: { rate: null } })
    expect(missing).toEqual([])
  })
})

describe('이수율이 가장 낮은 부서', () => {
  it('가장 낮은 곳을 고르고, 같으면 함께 고른다', () => {
    expect(lowestRateIds([row('a', 80), row('b', 60), row('c', null), row('d', 60)])).toEqual(['b', 'd'])
  })
  it('모두 100%이거나, 견줄 부서가 없거나, 모두 같으면 고르지 않는다', () => {
    expect(lowestRateIds([row('a', 100), row('b', 100)])).toEqual([])
    expect(lowestRateIds([row('a', 50)])).toEqual([])
    expect(lowestRateIds([row('a', 70), row('b', 70)])).toEqual([])
    expect(lowestRateIds([])).toEqual([])
  })
})

describe('부서별 미이수자와 근태 추이', () => {
  it('여러 과정이 남아도 한 사람은 한 번만 세고, 인원이 많은 부서부터 보여 준다', () => {
    const { missing } = departmentComparison(state(), TODAY)
    expect(missing.map(({ dept, people }) => [dept.id, people])).toEqual([['d1', [{ id: 'b', name: '나', courses: 2 }]], ['d2', [{ id: 'q', name: '품', courses: 1 }]]])
  })
  it('최근 6개월을 오래된 달부터, 지각·조퇴·결근을 더해 보여 준다', () => {
    const { months, trend } = departmentComparison(state(), TODAY)
    expect(months).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'])
    expect(trend.map((t) => t.counts)).toEqual([[0, 0, 0, 0, 0, 2], [0, 0, 0, 1, 0, 0]])
  })
  it('샘플에서 이번 달 건수와 미이수자는 비교 표·상세와 맞는다', () => {
    const sample = buildSampleState(TODAY, makeCtx())
    const { trend, missing } = departmentComparison(sample, TODAY)
    departmentOverview(sample, TODAY).forEach(({ dept, attendance }, i) => expect(trend[i].counts.at(-1), dept.name).toBe(attendance.late + attendance.early + attendance.absent))
    missing.forEach(({ dept, people }) => expect(people.length).toBe(departmentDetail(sample, dept.id, TODAY).members.filter((m) => m.remainingCourses.length).length))
  })
})
