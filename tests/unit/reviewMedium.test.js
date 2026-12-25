// 2-0 리뷰 M3(CSV 한도)·M4(입사일·퇴사일과 기록)
import { describe, expect, it } from 'vitest'
import { importEmployeesCsv, MAX_IMPORT_ROWS } from '../../src/domain/employeeImport.js'
import { recordsAfter, retireEmployee, updateEmployee } from '../../src/domain/employees.js'
import { baseState, employee, makeCtx } from './helpers.js'

describe('M3 CSV 가져오기 한도', () => {
  it(`${MAX_IMPORT_ROWS}줄을 넘으면 한 명도 등록하지 않고 안내한다`, () => {
    const rows = Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, i) => `T${i},이름,생산,사원,조립,2024-01-02,정규직`)
    const text = ['사번,이름,부서,직급,직무,입사일,고용형태,회사메일,개인메일', ...rows].join('\n')
    expect(importEmployeesCsv(baseState(), text, makeCtx()).error).toBe(`한 번에 ${MAX_IMPORT_ROWS}명까지 등록할 수 있습니다. 파일을 나눠 주세요.`)
  })
})

const withRecords = () => ({
  ...baseState(),
  employees: [employee()],
  enrollments: [{ id: 'n1', employeeId: 'e1', courseId: 'c', date: '2024-05-01', hours: 1, completed: true, cancelled: false }],
  attendance: [
    { id: 'a1', employeeId: 'e1', date: '2024-04-01', type: '출근', cancelled: false },
    { id: 'a2', employeeId: 'e1', date: '2027-01-05', type: '출근', cancelled: false },
    { id: 'a3', employeeId: 'e1', date: '2023-01-05', type: '출근', cancelled: true },
  ],
  leaves: [
    { id: 'l1', employeeId: 'e1', leaveTypeId: 'annual', startDate: '2027-01-04', endDate: '2027-01-04', days: 1, cancelled: false },
    { id: 'l2', employeeId: 'e1', leaveTypeId: 'annual', startDate: '2026-12-30', endDate: '2027-01-02', days: 2, cancelled: false },
  ],
})
const input = { empNo: 'A001', name: '김하늘', deptId: 'd1', rank: '사원', job: '조립', employmentType: '정규직', companyEmail: 'a001@example.com' }

describe('M4 입사일을 기록보다 뒤로 바꾸지 않는다', () => {
  it('가장 이른 기록 이후로 바꾸면 막고 건수를 알려 준다 (취소 기록은 세지 않음)', () => {
    const result = updateEmployee(withRecords(), 'e1', { ...input, hireDate: '2024-04-15' }, makeCtx())
    expect(result.error).toBe('입사일(2024-04-15)보다 앞선 기록이 1건 있습니다. 그 기록을 먼저 취소하거나 입사일을 다시 확인해 주세요.')
  })
  it('기록보다 앞이거나 같은 날로는 바꿀 수 있다', () => {
    expect(updateEmployee(withRecords(), 'e1', { ...input, hireDate: '2024-04-01' }, makeCtx()).ok).toBe(true)
  })
})

describe('M4 퇴사일 이후 기록', () => {
  it('퇴사일 다음 날부터 시작하는 기록을 센다', () => {
    expect(recordsAfter(withRecords(), 'e1', '2026-12-31')).toEqual({ attendance: 1, leaves: 1, enrollments: 0, total: 2 })
  })
  it('퇴사 처리하면 그 기록을 함께 취소한다 (기간이 퇴사일에 걸친 휴가는 둔다)', () => {
    const ctx = { newId: () => 'z', now: () => 'T' }
    const { state } = retireEmployee(withRecords(), 'e1', '2026-12-31', ctx)
    expect(state.attendance.find((r) => r.id === 'a2')).toMatchObject({ cancelled: true, cancelledAt: 'T' })
    expect(state.leaves.find((r) => r.id === 'l1')).toMatchObject({ cancelled: true })
    expect(state.leaves.find((r) => r.id === 'l2').cancelled).toBe(false)
    expect(state.attendance.find((r) => r.id === 'a1').cancelled).toBe(false)
  })
})
