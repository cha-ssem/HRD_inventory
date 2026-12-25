// 월간 인사 보고서 (src/domain/monthlyReport.js, Step 5)
import { describe, expect, it } from 'vitest'
import { buildSampleState } from '../../src/data/sampleData.js'
import { dashboardStats } from '../../src/domain/dashboard.js'
import { monthlyReport, monthlyReportCsv } from '../../src/domain/monthlyReport.js'
import { baseState, employee } from './helpers.js'

const TODAY = '2026-12-24'
const base = (extra) => ({ ...baseState(), ...extra })
const report = (state, month = '2026-11', today = TODAY) => monthlyReport(state, { month, today })

describe('인원', () => {
  const people = base({ employees: [
    employee({ id: 'a', empNo: '1' }),
    employee({ id: 'b', empNo: '2', hireDate: '2026-11-10', deptId: 'd2', employmentType: '계약직' }),
    employee({ id: 'c', empNo: '3', status: '퇴사', leaveDate: '2026-11-30' }),
    employee({ id: 'd', empNo: '4', status: '퇴사', leaveDate: '2026-12-10' }),
    employee({ id: 'e', empNo: '5', hireDate: '2026-12-01' }),
  ] })
  it('월말 인원, 전월 대비 증감, 부서별·고용 형태별 인원을 그달 기준으로 센다', () => {
    const { headcount } = report(people)
    expect(headcount).toMatchObject({ total: 3, previous: 3, change: 0 })
    expect(headcount.byDept).toEqual([{ name: '생산', count: 2 }, { name: '품질', count: 1 }])
    expect(headcount.byType).toEqual([{ name: '정규직', count: 2 }, { name: '계약직', count: 1 }])
  })
  it('입사자·퇴사자 명단이 나오고, 전월 인원 + 입사 - 퇴사 = 월말 인원이다', () => {
    const { joined, left, headcount } = report(people)
    expect(joined.map((e) => e.id)).toEqual(['b'])
    expect(left.map((e) => e.id)).toEqual(['c'])
    expect(headcount.previous + joined.length - left.length).toBe(headcount.total)
  })
  it('이번 달은 오늘까지만 센다', () => {
    const now = report(people, '2026-12', '2026-12-05')
    expect(now).toMatchObject({ asOf: '2026-12-05', partial: true })
    expect(now.headcount.total).toBe(4)
    expect(now.left).toEqual([])
    expect(report(people)).toMatchObject({ asOf: '2026-11-30', partial: false })
  })
  it('잘못된 달과 다음 달은 만들지 않는다', () => {
    expect(report(people, '2027-01')).toBeNull()
    expect(report(people, '2026-13')).toBeNull()
    expect(report(people, '')).toBeNull()
  })
})

describe('교육', () => {
  const course = (id, title, extra = {}) => ({ id, title, active: true, mandatory: false, requiredHours: 0, targetDeptIds: [], hours: 2, ...extra })
  const done = (id, employeeId, courseId, date, extra = {}) => ({ id, employeeId, courseId, date, hours: 2, completed: true, cancelled: false, ...extra })
  const state = base({
    employees: [employee({ id: 'a' }), employee({ id: 'b', empNo: 'A002' })],
    courses: [course('c1', '의무', { mandatory: true, requiredHours: 2 }), course('c2', '직무')],
    enrollments: [
      done('1', 'a', 'c1', '2026-11-03'), done('2', 'a', 'c2', '2026-11-03'), done('3', 'b', 'c2', '2026-11-04'), done('4', 'b', 'c2', '2026-11-05'),
      done('5', 'b', 'c1', '2026-12-01'), done('6', 'b', 'c1', '2026-11-06', { cancelled: true }), done('7', 'b', 'c1', '2026-11-07', { completed: false }),
    ],
  })
  it('이달 이수 건수·인원·시간과 과정별 인원을 센다', () => {
    const { training } = report(state)
    expect(training).toMatchObject({ records: 4, people: 2, hours: 8 })
    expect(training.byCourse).toEqual([{ title: '의무', people: 1, hours: 2 }, { title: '직무', people: 2, hours: 6 }])
  })
  it('의무교육 이수율은 그달 말까지의 기록으로 계산한다', () => {
    expect(report(state).training.mandatory).toEqual([{ title: '의무', targets: 2, done: 1, rate: 50 }])
    expect(report(state, '2026-12').training.mandatory[0].rate).toBe(100)
  })
})

describe('근태와 휴가', () => {
  const state = base({
    employees: [employee({ id: 'a' }), employee({ id: 'b', empNo: 'A002', deptId: 'd2' })],
    attendance: [['1', 'a', '2026-11-03', '지각'], ['2', 'a', '2026-11-04', '지각'], ['3', 'b', '2026-11-04', '결근'], ['4', 'b', '2026-11-05', '출장'], ['5', 'a', '2026-10-05', '조퇴']]
      .map(([id, employeeId, date, type]) => ({ id, employeeId, date, type, cancelled: false }))
      .concat([{ id: '6', employeeId: 'a', date: '2026-11-06', type: '결근', cancelled: true }]),
    leaves: [
      { id: '1', employeeId: 'a', leaveTypeId: 'annual', startDate: '2026-10-29', endDate: '2026-11-03', days: 4, cancelled: false },
      { id: '2', employeeId: 'b', leaveTypeId: 'half-am', startDate: '2026-11-05', endDate: '2026-11-05', days: 0.5, cancelled: false },
      { id: '3', employeeId: 'b', leaveTypeId: 'sick', startDate: '2026-11-09', endDate: '2026-11-09', days: 1, cancelled: true },
    ],
  })
  it('부서별 지각·조퇴·결근만 센다', () => {
    expect(report(state).attendance).toEqual([{ name: '생산', late: 2, early: 0, absent: 0 }, { name: '품질', late: 0, early: 0, absent: 1 }])
  })
  it('달을 넘긴 휴가는 그달에 쓴 평일만 센다', () => {
    expect(report(state).leaves).toEqual([{ name: '연차', days: 2 }, { name: '오전 반차', days: 0.5 }])
    expect(report(state, '2026-10').leaves).toEqual([{ name: '연차', days: 2 }])
  })
  it('이번 달에 아직 쓰지 않은 휴가는 세지 않는다', () => {
    expect(report(state, '2026-11', '2026-11-02').leaves).toEqual([{ name: '연차', days: 1 }])
  })
  it('보고서에 휴가 쓴 사람이나 평가 점수가 들어가지 않는다', () => {
    const result = report({ ...state, reviews: [{ id: 'r', employeeId: 'a', score: 5, comment: '평가 의견' }] })
    expect(Object.keys(result).toSorted()).toEqual(['asOf', 'attendance', 'headcount', 'joined', 'leaves', 'left', 'month', 'partial', 'training'])
    expect(JSON.stringify(result.leaves)).not.toContain('김하늘')
    expect(JSON.stringify(result)).not.toContain('평가 의견')
  })
})

describe('샘플 데이터와 CSV', () => {
  it('대시보드와 같은 인원이 나온다', () => {
    const sample = buildSampleState(TODAY)
    const result = report(sample, '2026-12')
    const stats = dashboardStats(sample, TODAY)
    expect(result.headcount.total).toBe(stats.headcount)
    expect([result.joined.length, result.left.length]).toEqual([stats.hiredThisMonth, stats.leftThisMonth])
  })
  it('항목별로 내려받는다', () => {
    const csv = monthlyReportCsv(buildSampleState(TODAY), { month: '2026-12', today: TODAY })
    expect(csv).toContain('구분,항목,값')
    expect(csv).toMatch(/인원,재직 인원,\d+/)
    expect(csv).toMatch(/의무교육 이수율\(%\),/)
  })
})
