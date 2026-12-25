// 부서 현황 (src/domain/departmentStatus.js, Step 5)
import { describe, expect, it } from 'vitest'
import { buildSampleState } from '../../src/data/sampleData.js'
import { dashboardStats } from '../../src/domain/dashboard.js'
import { recentMonths } from '../../src/domain/dates.js'
import { departmentDetail, departmentOverview } from '../../src/domain/departmentStatus.js'
import { incompleteEmployeeIds } from '../../src/domain/mandatory.js'
import { monthlyReport } from '../../src/domain/monthlyReport.js'
import { baseState, employee } from './helpers.js'

const TODAY = '2026-12-24'
const course = (id, title, extra = {}) => ({ id, title, active: true, mandatory: true, requiredHours: 2, targetDeptIds: [], hours: 2, ...extra })
const done = (id, employeeId, courseId, extra = {}) => ({ id, employeeId, courseId, date: '2026-05-01', hours: 2, completed: true, cancelled: false, ...extra })
const leave = (id, employeeId, startDate, endDate, extra = {}) => ({ id, employeeId, leaveTypeId: 'sick', startDate, endDate, days: 1, note: '비밀 메모', cancelled: false, ...extra })
const attend = (id, employeeId, date, type, extra = {}) => ({ id, employeeId, date, type, cancelled: false, ...extra })

const state = () => ({
  ...baseState(),
  employees: [
    employee({ id: 'b', empNo: 'A002', name: '나' }),
    employee({ id: 'a', empNo: 'A001', name: '가', status: '휴직' }),
    employee({ id: 'x', empNo: 'A003', name: '퇴사자', status: '퇴사', leaveDate: '2026-12-10' }),
    employee({ id: 'q', empNo: 'A004', name: '품', deptId: 'd2' }),
  ],
  courses: [course('c1', '공통'), course('c2', '생산만', { targetDeptIds: ['d1'] })],
  enrollments: [done('1', 'a', 'c1'), done('2', 'a', 'c2'), done('3', 'b', 'c1', { hours: 1 }), done('4', 'b', 'c2', { cancelled: true }), done('5', 'x', 'c1')],
  attendance: [
    attend('1', 'b', '2026-12-02', '지각'), attend('2', 'b', '2026-11-02', '결근'), attend('3', 'b', '2026-06-30', '지각'),
    attend('4', 'b', '2026-12-03', '조퇴', { cancelled: true }), attend('5', 'b', '2026-12-28', '지각'), attend('6', 'x', '2026-12-04', '조퇴'), attend('7', 'b', '2026-12-07', '출장'),
  ],
  leaves: [
    leave('1', 'b', '2026-12-23', '2026-12-24'), leave('2', 'a', '2027-01-06', '2027-01-08'), leave('3', 'b', '2027-01-07', '2027-01-07'),
    leave('4', 'b', '2026-12-29', '2026-12-29', { cancelled: true }), leave('5', 'q', '2026-12-28', '2026-12-28'), leave('6', 'b', '2026-12-01', '2026-12-02'),
  ],
})

describe('전체 부서 비교', () => {
  const row = (id) => departmentOverview(state(), TODAY).find((r) => r.dept.id === id)
  it('사용 중인 부서만 보여 준다', () => {
    expect(departmentOverview(state(), TODAY).map((r) => r.dept.name)).toEqual(['생산', '품질'])
  })
  it('재직 인원에는 휴직을 넣고 퇴사는 뺀다', () => {
    expect(row('d1')).toMatchObject({ headcount: 2, suspended: 1, leaveToday: 1, perPerson: 2.5 })
  })
  it('이수율은 과정별 대상 인원의 합으로 계산한다', () => {
    expect(row('d1').mandatory).toEqual({ targets: 4, done: 2, rate: 50 })
    expect(row('d2').mandatory).toEqual({ targets: 1, done: 0, rate: 0 })
  })
  it('대상이 없으면 이수율을 0%로 꾸미지 않는다', () => {
    expect(departmentOverview({ ...state(), courses: [] }, TODAY)[0].mandatory).toEqual({ targets: 0, done: 0, rate: null })
  })
  it('이달 근태는 오늘까지의 지각·조퇴·결근만 세고, 취소는 뺀다', () => {
    expect(row('d1').attendance).toEqual({ late: 1, early: 1, absent: 0 })
  })
})

describe('부서 상세', () => {
  const detail = () => departmentDetail(state(), 'd1', TODAY)
  it('직원을 사번 순으로, 교육 시간·남은 의무교육·연차 잔여와 함께 보여 준다', () => {
    const { members } = detail()
    expect(members.map((m) => m.employee.name)).toEqual(['가', '나'])
    expect(members[0]).toMatchObject({ hours: 4, remainingCourses: [] })
    expect(members[1]).toMatchObject({ hours: 1, remainingCourses: ['공통', '생산만'] })
    expect(members[1].leaveRemaining).toEqual(expect.any(Number))
  })
  it('의무교육 과정별 미이수자는 이 부서 사람만 나온다', () => {
    expect(detail().courses.map((c) => [c.title, c.done, c.targets, c.incomplete.map((e) => e.name)]))
      .toEqual([['공통', 1, 2, ['나']], ['생산만', 1, 2, ['나']]])
    expect(departmentDetail(state(), 'd2', TODAY).courses.map((c) => c.title)).toEqual(['공통'])
  })
  it('최근 6개월 근태를 최근 달부터 보여 준다', () => {
    const { attendanceMonths } = detail()
    expect(attendanceMonths.map((m) => m.month)).toEqual(['2026-12', '2026-11', '2026-10', '2026-09', '2026-08', '2026-07'])
    expect(attendanceMonths[1]).toEqual({ month: '2026-11', late: 0, early: 0, absent: 1 })
  })
  it('휴가 예정은 오늘을 포함한 2주이고, 종류와 메모를 담지 않는다', () => {
    const { upcoming } = detail()
    expect(upcoming.map((r) => [r.name, r.startDate, r.endDate])).toEqual([['나', '2026-12-23', '2026-12-24'], ['가', '2027-01-06', '2027-01-08']])
    expect(Object.keys(upcoming[0]).toSorted()).toEqual(['employeeId', 'endDate', 'name', 'startDate'])
  })
  it('평가 점수와 의견이 들어가지 않는다', () => {
    const result = departmentDetail({ ...state(), reviews: [{ id: 'r', employeeId: 'a', score: 5, comment: '평가 의견' }] }, 'd1', TODAY)
    expect(JSON.stringify(result)).not.toMatch(/평가 의견|score|비밀 메모/)
  })
  it('없는 부서와 사용 중지한 부서는 만들지 않는다', () => {
    expect(departmentDetail(state(), 'none', TODAY)).toBeNull()
    expect(departmentDetail(state(), 'd3', TODAY)).toBeNull()
  })
})

describe('다른 화면과 같은 숫자', () => {
  const sample = buildSampleState(TODAY)
  const rows = departmentOverview(sample, TODAY)
  const sum = (pick) => rows.reduce((total, r) => total + pick(r), 0)
  it('대시보드의 재직 인원·오늘 휴가·의무교육 미이수와 맞는다', () => {
    const stats = dashboardStats(sample, TODAY)
    expect([sum((r) => r.headcount), sum((r) => r.leaveToday)]).toEqual([stats.headcount, stats.onLeaveToday])
    const names = rows.flatMap((r) => departmentDetail(sample, r.dept.id, TODAY).members.filter((m) => m.remainingCourses.length))
    expect(names).toHaveLength(incompleteEmployeeIds(sample, 2026).length)
  })
  it('월간 보고서의 부서별 근태와 맞는다', () => {
    expect(rows.map((r) => ({ name: r.dept.name, ...r.attendance }))).toEqual(monthlyReport(sample, { month: '2026-12', today: TODAY }).attendance)
  })
})

describe('최근 달 목록', () => {
  it('해를 넘겨도 이어진다', () => {
    expect(recentMonths('2026-02-28', 3)).toEqual(['2026-02', '2026-01', '2025-12'])
  })
})
