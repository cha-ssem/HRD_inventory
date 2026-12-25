// 교육과정: 교육 기간, 요약 카드, 올해 이수 (src/domain/courseStatus.js)
import { describe, expect, it } from 'vitest'
import { buildSampleState } from '../../src/data/sampleData.js'
import { addCourse, updateCourse } from '../../src/domain/courses.js'
import { courseCards, courseRows, periodText } from '../../src/domain/courseStatus.js'
import { mandatoryStatus } from '../../src/domain/mandatory.js'
import { stateProblem } from '../../src/domain/stateSchema.js'
import { baseState, employee, makeCtx } from './helpers.js'

const TODAY = '2026-12-23' // 수요일
const course = (id, over = {}) => ({ id, title: id, category: '직무', method: '사내', hours: 2, mandatory: false, requiredHours: 0, targetDeptIds: [], competencyIds: ['k1'], active: true, ...over })
const took = (id, employeeId, courseId, over = {}) => ({ id, employeeId, courseId, date: '2026-05-04', completed: true, hours: 2, note: '', cancelled: false, ...over })
const state = {
  ...baseState(),
  employees: [employee({ id: 'a', empNo: 'A1' }), employee({ id: 'b', empNo: 'A2' })],
  competencies: [{ id: 'k1', name: '가', scaleMax: 5, jobs: [], active: true }, { id: 'k2', name: '나', scaleMax: 5, jobs: [], active: false }],
  courses: [
    course('의무', { mandatory: true, requiredHours: 2, competencyIds: [] }),
    course('다한 의무', { mandatory: true, requiredHours: 2, competencyIds: [] }),
    course('늦게 끝남', { startDate: '2026-12-01', endDate: '2027-01-08' }),
    course('오늘 끝남', { startDate: '2026-12-23', endDate: '2026-12-23' }),
    course('끝난 과정', { startDate: '2026-12-01', endDate: '2026-12-22', competencyIds: [] }),
    course('시작 전', { startDate: '2026-12-24', endDate: '2026-12-26', competencyIds: ['k2'] }),
    course('중지', { startDate: '2026-12-01', endDate: '2026-12-31', active: false, competencyIds: undefined }),
  ],
  enrollments: [
    took('1', 'a', '의무'), took('2', 'a', '다한 의무'), took('3', 'b', '다한 의무'),
    took('4', 'a', '늦게 끝남'), took('5', 'a', '늦게 끝남', { date: '2026-06-01' }),
    took('6', 'b', '늦게 끝남', { completed: false }), took('7', 'b', '늦게 끝남', { cancelled: true }), took('8', 'b', '늦게 끝남', { date: '2025-06-01' }),
  ],
}
const titles = (focus) => courseRows(state, TODAY, focus).map((r) => r.course.title)

describe('교육 기간 입력', () => {
  const input = { title: '새 과정', category: '직무', method: '사내', hours: '2', targetDeptIds: [] }
  const add = (over) => addCourse(baseState(), { ...input, ...over }, makeCtx())
  it('비워 두어도 되고, 하루짜리도 된다', () => {
    expect(add({}).state.courses[0]).toMatchObject({ startDate: '', endDate: '' })
    expect(add({ startDate: TODAY, endDate: TODAY }).state.courses[0]).toMatchObject({ startDate: TODAY, endDate: TODAY })
  })
  it('한쪽만 넣거나, 날짜가 틀리거나, 종료일이 앞서면 막는다', () => {
    expect(add({ startDate: TODAY }).error).toContain('함께')
    expect(add({ startDate: '2026-02-30', endDate: TODAY }).error).toContain('올바른 날짜')
    expect(add({ startDate: TODAY, endDate: '2026-12-22' }).error).toContain('종료일')
  })
  it('지울 수 있고, 기간 항목이 없는 입력으로 고치면 원래 기간이 남는다', () => {
    const made = add({ startDate: TODAY, endDate: TODAY }).state
    const id = made.courses[0].id
    expect(updateCourse(made, id, input, makeCtx()).state.courses[0].startDate).toBe(TODAY)
    expect(updateCourse(made, id, { ...input, startDate: '', endDate: '' }, makeCtx()).state.courses[0].startDate).toBe('')
  })
  it('기간이 없는 예전 백업은 그대로 받고, 잘못된 날짜는 막는다', () => {
    const sample = buildSampleState(TODAY)
    const withCourse = (over) => ({ ...sample, courses: [{ ...sample.courses[0], ...over }] })
    expect(stateProblem(withCourse({ startDate: undefined, endDate: undefined }))).toBe('')
    expect(stateProblem(withCourse({ startDate: '12월', endDate: '' }))).toContain('시작일')
  })
})

describe('교육과정 요약 카드', () => {
  it('네 카드를 센다', () => {
    expect(courseCards(state, TODAY)).toEqual({
      active: { count: 6, mandatory: 2 }, ongoing: { count: 2, endingThisWeek: 1 }, unfinished: { count: 1, mandatory: 2 }, unlinked: { count: 2 },
    })
  })
  it('카드마다 해당 과정만, 진행 중인 과정은 끝나는 날이 가까운 순서로 나온다', () => {
    expect(titles('active')).not.toContain('중지')
    expect(titles('ongoing')).toEqual(['오늘 끝남', '늦게 끝남'])
    expect(titles('unfinished')).toEqual(['의무'])
    expect(titles('unlinked')).toEqual(['끝난 과정', '시작 전'])
    expect(titles('')).toHaveLength(7)
  })
  it('올해 이수: 사람은 한 번만 세고, 미이수·취소·지난해 기록은 뺀다', () => {
    const doneOf = (title) => { const { done, targets } = courseRows(state, TODAY).find((r) => r.course.title === title); return [done, targets] }
    expect(doneOf('늦게 끝남')).toEqual([1, null])
    expect(doneOf('의무')).toEqual([1, 2])
  })
  it('샘플의 의무교육 이수 인원은 의무교육 점검과 같고, 진행 중인 과정이 있다', () => {
    const sample = buildSampleState(TODAY)
    const rows = courseRows(sample, TODAY).filter((r) => r.targets !== null)
    expect(rows.map((r) => r.targets - r.done)).toEqual(mandatoryStatus(sample, 2026).map((m) => m.incomplete.length))
    for (const day of ['2026-12-23', '2026-12-25', '2026-12-27', '2026-12-28']) expect(courseCards(buildSampleState(day), day).ongoing).toEqual({ count: 2, endingThisWeek: 1 })
  })
})

describe('교육 기간 표시', () => {
  it('올해 시작하면 월·일만 적고, 1년이 넘을 때만 끝나는 해를 적는다', () => {
    expect(periodText({ startDate: '2026-12-15', endDate: '2026-12-31' }, TODAY)).toBe('12-15 ~ 12-31')
    expect(periodText({ startDate: '2026-12-15', endDate: '2027-01-08' }, TODAY)).toBe('12-15 ~ 01-08')
    expect(periodText({ startDate: '2027-01-15', endDate: '2027-01-16' }, TODAY)).toBe('2027-01-15 ~ 01-16')
    expect(periodText({ startDate: '2026-12-15', endDate: '2027-12-15' }, TODAY)).toBe('12-15 ~ 2027-12-15')
    expect(periodText({ startDate: TODAY, endDate: TODAY }, TODAY)).toBe('12-23')
    expect(periodText({}, TODAY)).toBe('')
  })
})
