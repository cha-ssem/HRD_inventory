// 근속·퇴사 분석 (src/domain/tenure.js, Step 6-2)
import { describe, expect, it } from 'vitest'
import { buildSampleState } from '../../src/data/sampleData.js'
import { dashboardStats } from '../../src/domain/dashboard.js'
import { monthlyReport } from '../../src/domain/monthlyReport.js'
import { tenureCsv, tenureReport, tenureText } from '../../src/domain/tenure.js'
import { baseState, employee } from './helpers.js'

const TODAY = '2026-12-24'
const emp = (id, hireDate, leaveDate = '', extra = {}) => employee({ id, empNo: id, name: `이름${id}`, hireDate, leaveDate, status: leaveDate ? '퇴사' : '재직', ...extra })
const report = (employees, today = TODAY) => tenureReport({ ...baseState(), employees }, today)
const counts = (bands) => bands.map((b) => b.count)

describe('근속', () => {
  it('기간별로 나눈다. 딱 1년·3년·5년·10년이 되는 날부터 다음 구간이다', () => {
    const { bands } = report([
      emp('1', '2025-12-25'), emp('2', '2025-12-24'), emp('3', '2023-12-25'), emp('4', '2023-12-24'),
      emp('5', '2021-12-24'), emp('6', '2016-12-25'), emp('7', '2016-12-24'),
    ])
    expect(bands.map((b) => b.label)).toEqual(['1년 미만', '1~3년', '3~5년', '5~10년', '10년 이상'])
    expect(counts(bands)).toEqual([1, 2, 1, 2, 1])
  })
  it('평균 근속은 재직자만, 휴직을 넣고 퇴사와 입사 예정은 뺀다', () => {
    const result = report([emp('1', '2024-12-24'), emp('2', '2025-12-24', '', { status: '휴직' }), emp('3', '2010-01-01', '2026-01-01'), emp('4', '2027-01-02')])
    expect(result).toMatchObject({ headcount: 2, averageMonths: 18 })
  })
  it('직원이 없으면 평균을 0으로 꾸미지 않는다', () => {
    expect(report([])).toMatchObject({ headcount: 0, averageMonths: null, leaverCount: 0 })
  })
  it('개월을 읽기 쉽게 쓴다', () => {
    expect([null, 0, 5, 12, 63].map(tenureText)).toEqual(['-', '1개월 미만', '5개월', '1년', '5년 3개월'])
  })
})

describe('퇴사율', () => {
  const people = [
    emp('1', '2020-01-01'), emp('2', '2020-01-01'), emp('3', '2020-01-01'),
    emp('4', '2020-01-01', '2026-03-01'), emp('5', '2026-02-01', '2026-05-01', { deptId: 'd2' }), emp('6', '2020-01-01', '2025-12-31'),
  ]
  it('그해 퇴사 인원을 연초·연말 인원의 평균으로 나눈다', () => {
    const { years } = report(people)
    expect(years.map((y) => y.year)).toEqual([2026, 2025, 2024])
    expect(years[0]).toEqual({ year: 2026, start: 4, end: 3, left: 2, rate: 57.1, partial: true })
    expect(years[1]).toEqual({ year: 2025, start: 5, end: 4, left: 1, rate: 22.2, partial: false })
    expect(years[2]).toMatchObject({ left: 0, rate: 0 })
  })
  it('올해는 오늘까지만 센다', () => {
    expect(report(people, '2026-04-01').years[0]).toMatchObject({ end: 4, left: 1, partial: true })
    expect(report(people, '2026-12-31').years[0].partial).toBe(false)
  })
  it('그해에 직원이 없었으면 퇴사율을 비운다', () => {
    expect(report([emp('1', '2026-01-02')]).years[2]).toMatchObject({ start: 0, end: 0, left: 0, rate: null })
  })
  it('부서별은 올해 퇴사 인원만 세고, 비율은 만들지 않는다', () => {
    expect(report(people).departments).toEqual([{ name: '생산', headcount: 3, left: 1 }, { name: '품질', headcount: 0, left: 1 }])
  })
  it('사용 중지한 부서는 올해 퇴사자가 있을 때만 보여 준다', () => {
    expect(report([...people, emp('7', '2020-01-01', '2026-06-01', { deptId: 'd3' })]).departments.at(-1)).toEqual({ name: '폐지부서', headcount: 0, left: 1 })
  })
})

describe('퇴사자의 근속', () => {
  it('입사부터 퇴사까지의 기간으로 나누고, 앞으로 퇴사할 사람은 넣지 않는다', () => {
    const result = report([emp('1', '2026-01-01', '2026-06-01'), emp('2', '2020-01-01', '2024-06-01'), emp('3', '2020-01-01', '2026-12-31')])
    expect(result.leaverCount).toBe(2)
    expect(counts(result.leaverBands)).toEqual([1, 0, 1, 0, 0])
    expect(result.headcount).toBe(1)
  })
})

describe('다른 화면과 같은 숫자, CSV', () => {
  const sample = buildSampleState(TODAY)
  it('대시보드·월간 보고서와 재직 인원이 같다', () => {
    const result = tenureReport(sample, TODAY)
    expect(result.headcount).toBe(dashboardStats(sample, TODAY).headcount)
    expect(result.headcount).toBe(monthlyReport(sample, { month: '2026-12', today: TODAY }).headcount.total)
    expect(counts(result.bands).reduce((a, b) => a + b, 0)).toBe(result.headcount)
    expect(result.departments.reduce((sum, d) => sum + d.left, 0)).toBe(result.years[0].left)
  })
  it('결과와 CSV에 개인 이름이나 사번이 없다', () => {
    const text = JSON.stringify(tenureReport(sample, TODAY)) + tenureCsv(sample, TODAY)
    sample.employees.forEach((e) => {
      expect(text).not.toContain(e.name)
      expect(text).not.toContain(e.empNo)
    })
    expect(tenureCsv(sample, TODAY)).toMatch(/퇴사율\(%\),2026년/)
  })
})
