// 대시보드 질문 3개 (src/domain/dashboardQuestions.js, Step 5)
import { describe, expect, it } from 'vitest'
import { buildSampleState } from '../../src/data/sampleData.js'
import { attendanceTrend, leaveWeeks, todoList, topRows } from '../../src/domain/dashboardQuestions.js'
import { mondayOf } from '../../src/domain/dates.js'
import { departmentOverview } from '../../src/domain/departmentStatus.js'
import { mandatoryStatus } from '../../src/domain/mandatory.js'
import { baseState, employee } from './helpers.js'

const TODAY = '2026-12-24' // 목요일
const leave = (id, employeeId, startDate, endDate = startDate, extra = {}) => ({ id, employeeId, leaveTypeId: 'sick', startDate, endDate, days: 1, note: '비밀 메모', cancelled: false, ...extra })
const attend = (id, employeeId, date, type = '지각', extra = {}) => ({ id, employeeId, date, type, cancelled: false, ...extra })
const people = [
  employee({ id: 'a', empNo: 'A001', name: '가' }), employee({ id: 'b', empNo: 'A002', name: '나' }),
  employee({ id: 'q', empNo: 'A003', name: '품', deptId: 'd2' }), employee({ id: 'x', empNo: 'A004', name: '퇴', status: '퇴사', leaveDate: '2026-12-20' }),
]
const base = (extra) => ({ ...baseState(), employees: people, ...extra })

describe('한 주의 시작', () => {
  it('월요일을 찾는다. 일요일은 앞 주에 속하고, 해를 넘겨도 맞다', () => {
    expect(['2026-12-21', '2026-12-24', '2026-12-27', '2027-01-01'].map(mondayOf)).toEqual(['2026-12-21', '2026-12-21', '2026-12-21', '2026-12-28'])
  })
})

describe('이번 주에 챙겨야 할 일', () => {
  const course = (id, extra = {}) => ({ id, title: id, active: true, mandatory: true, requiredHours: 1, targetDeptIds: [], ...extra })
  const state = base({
    courses: [course('적게', { targetDeptIds: ['d2'] }), course('많이'), course('끝', { targetDeptIds: ['d2'] })],
    enrollments: [{ id: '1', employeeId: 'q', courseId: '끝', date: '2026-03-02', hours: 1, completed: true, cancelled: false }],
  })
  it('남은 의무교육을 인원이 많은 과정부터 보여 주고, 다 마친 과정은 뺀다', () => {
    expect(todoList(state, TODAY).courses).toEqual([{ id: '많이', title: '많이', count: 3, total: 3 }, { id: '적게', title: '적게', count: 1, total: 1 }])
  })
  it('올해 남은 날은 오늘을 포함하고, 10월부터만 주의로 표시한다', () => {
    expect(todoList(state, TODAY)).toMatchObject({ daysLeft: 8, urgent: true })
    expect(todoList(state, '2026-12-31').daysLeft).toBe(1)
    expect([todoList(state, '2026-09-30').urgent, todoList(state, '2026-10-01').urgent]).toEqual([false, true])
  })
  it('오늘부터 다음 주까지의 휴가만 날짜순으로 보여 주고, 종류와 메모는 담지 않는다', () => {
    const { leaves } = todoList(base({ leaves: [
      leave('1', 'b', '2026-12-31', '2027-01-05'), leave('2', 'a', '2026-12-23', '2026-12-24'), leave('3', 'a', '2026-12-22'), leave('4', 'a', '2027-01-04'),
      leave('5', 'q', '2026-12-28', '2026-12-28', { cancelled: true }), leave('6', 'x', '2026-12-28'),
    ] }), TODAY)
    expect(leaves).toEqual([
      { id: 'a', name: '가', dept: '생산', startDate: '2026-12-23', endDate: '2026-12-24' },
      { id: 'b', name: '나', dept: '생산', startDate: '2026-12-31', endDate: '2027-01-05' },
    ])
  })
})

describe('휴가가 몰리는 주', () => {
  const weeks = (leaves) => leaveWeeks(base({ leaves }), TODAY)
  it('이번 주 월요일부터 8주를 보여 준다', () => {
    const rows = weeks([])
    expect(rows.map((w) => w.start)).toHaveLength(8)
    expect([rows[0].start, rows[1].start, rows[7].start]).toEqual(['2026-12-21', '2026-12-28', '2027-02-08'])
    expect(rows.every((w) => w.people.length === 0 && !w.peak)).toBe(true)
  })
  it('한 사람이 한 주에 여러 번 쉬어도 한 명으로 세고, 주를 넘긴 휴가는 두 주에 모두 센다', () => {
    const rows = weeks([leave('1', 'a', '2026-12-28'), leave('2', 'a', '2026-12-30'), leave('3', 'b', '2026-12-31', '2027-01-04')])
    expect(rows.map((w) => w.people.length)).toEqual([0, 2, 1, 0, 0, 0, 0, 0])
    expect(rows[1].people[0]).toEqual({ id: 'a', name: '가', dept: '생산', periods: [{ startDate: '2026-12-28', endDate: '2026-12-28' }, { startDate: '2026-12-30', endDate: '2026-12-30' }] })
  })
  it('주말만 걸친 주는 세지 않는다', () => {
    expect(weeks([leave('1', 'a', '2027-01-02', '2027-01-04')]).map((w) => w.people.length).slice(0, 3)).toEqual([0, 0, 1])
  })
  it('가장 많은 주를 표시하되, 1명뿐이면 몰린다고 하지 않는다', () => {
    const two = [leave('1', 'a', '2026-12-28'), leave('2', 'b', '2026-12-28'), leave('3', 'a', '2027-01-04')]
    expect(weeks(two).map((w) => w.peak).slice(0, 3)).toEqual([false, true, false])
    expect(weeks([two[0]]).some((w) => w.peak)).toBe(false)
  })
})

describe('지각·결근이 늘어난 부서', () => {
  const trend = (attendance) => attendanceTrend(base({ attendance }), TODAY)
  it('최근 30일과 그 전 30일을 비교한다 (경계 날짜 포함)', () => {
    const rows = trend([attend('1', 'a', '2026-12-24'), attend('2', 'a', '2026-11-25'), attend('3', 'a', '2026-11-24'), attend('4', 'a', '2026-10-26'), attend('5', 'a', '2026-10-25'), attend('6', 'a', '2026-12-25')])
    expect(rows.find((r) => r.dept.id === 'd1')).toMatchObject({ previous: 2, recent: 2, change: 0, alert: false })
  })
  it('지각과 결근만 세고 취소는 뺀다', () => {
    const rows = trend([attend('1', 'a', '2026-12-01', '결근'), attend('2', 'a', '2026-12-02', '조퇴'), attend('3', 'a', '2026-12-03', '지각', { cancelled: true })])
    expect(rows.find((r) => r.dept.id === 'd1').recent).toBe(1)
  })
  it('많이 늘어난 부서부터, 2건 이상 늘었을 때만 주의로 표시한다', () => {
    const rows = trend([attend('1', 'a', '2026-12-01'), attend('2', 'q', '2026-12-01'), attend('3', 'q', '2026-12-02')])
    expect(rows.map((r) => [r.dept.name, r.change, r.alert])).toEqual([['품질', 2, true], ['생산', 1, false]])
  })
})

describe('부서가 많을 때', () => {
  it('많이 늘어난 순서로 앞의 몇 곳만 보여 주고 나머지 수를 알려 준다', () => {
    const rows = [1, 2, 3, 4, 5, 6, 7]
    expect(topRows(rows, 5)).toEqual({ shown: [1, 2, 3, 4, 5], hidden: 2 })
    expect(topRows(rows.slice(0, 5), 5)).toEqual({ shown: [1, 2, 3, 4, 5], hidden: 0 })
  })
})

describe('샘플 데이터', () => {
  const sample = buildSampleState(TODAY)
  it('의무교육 점검 화면과 같은 인원이 나온다', () => {
    const expected = mandatoryStatus(sample, 2026).filter((r) => r.incomplete.length).map((r) => [r.course.id, r.incomplete.length])
    expect(Object.fromEntries(todoList(sample, TODAY).courses.map((c) => [c.id, c.count]))).toEqual(Object.fromEntries(expected))
  })
  it('과정별 대상 인원도 의무교육 점검 화면과 같다', () => {
    const totals = Object.fromEntries(mandatoryStatus(sample, 2026).map((r) => [r.course.id, r.targets.length]))
    todoList(sample, TODAY).courses.forEach((c) => expect(c.total).toBe(totals[c.id]))
  })
  it('앞으로의 휴가가 있어 몰리는 주가 보인다', () => {
    expect(leaveWeeks(sample, TODAY).slice(1).some((w) => w.peak)).toBe(true)
  })
  it('사용 중인 부서가 모두 나온다', () => {
    expect(attendanceTrend(sample, TODAY)).toHaveLength(departmentOverview(sample, TODAY).length)
  })
})
