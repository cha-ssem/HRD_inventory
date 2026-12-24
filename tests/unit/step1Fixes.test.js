// Step 1 점검(hr-dev-plan.md 8.3)에서 찾은 보완 사항
import { describe, expect, it } from 'vitest'
import { recordAttendance } from '../../src/domain/attendance.js'
import { recordEnrollments } from '../../src/domain/enrollments.js'
import { recordLeave } from '../../src/domain/leave.js'
import { activeLeaveTypes, addLeaveType, updateLeaveType } from '../../src/domain/leaveTypes.js'
import { addDepartment, renameDepartment, setDepartmentActive } from '../../src/domain/organization.js'
import { addCompetency, updateCompetency } from '../../src/domain/reviews.js'
import { cancelAttendance } from '../../src/domain/attendance.js'
import { baseState, employee, makeCtx } from './helpers.js'

const LATER = { newId: () => 'z', now: () => '2026-12-25T09:00:00.000Z' }
const withPeople = () => ({
  ...baseState(),
  employees: [employee(), employee({ id: 'e2', empNo: 'A002', status: '퇴사', leaveDate: '2026-06-30' })],
  courses: [{ id: 'c1', title: '안전', hours: 2, active: true }],
})

describe('#1 퇴사 직원 근태', () => {
  it('퇴사한 직원에게는 근태를 기록할 수 없다', () => {
    const result = recordAttendance(withPeople(), { employeeId: 'e2', date: '2026-03-03', type: '출근' }, makeCtx())
    expect(result.error).toBe('퇴사한 직원에게는 기록할 수 없습니다.')
  })
})

describe('#2 입사일 이전 교육일', () => {
  it('입사일 이전 날짜로 교육을 기록할 수 없다', () => {
    const result = recordEnrollments(withPeople(), { courseId: 'c1', date: '2024-03-01', employeeIds: ['e1'] }, makeCtx())
    expect(result.error).toBe('입사일 이전 교육일입니다: A001')
  })
  it('입사일 당일은 기록할 수 있다', () => {
    expect(recordEnrollments(withPeople(), { courseId: 'c1', date: '2024-03-02', employeeIds: ['e1'] }, makeCtx()).ok).toBe(true)
  })
})

describe('#3 휴가 기간 한도', () => {
  const entry = (endDate) => ({ employeeId: 'e1', leaveTypeId: 'sick', startDate: '2026-01-01', endDate })
  it('90일까지는 기록할 수 있다', () => {
    expect(recordLeave(withPeople(), entry('2026-03-31'), makeCtx()).ok).toBe(true)
  })
  it('91일 이상은 거절한다', () => {
    expect(recordLeave(withPeople(), entry('2026-04-01'), makeCtx()).error).toBe('휴가는 한 번에 90일까지 입력할 수 있습니다. 나눠서 입력해 주세요.')
    expect(recordLeave(withPeople(), entry('2099-12-31'), makeCtx()).ok).toBe(false)
  })
})

describe('#4 휴가 종류 관리', () => {
  it('새 휴가 종류를 추가한다', () => {
    const result = addLeaveType(baseState(), { name: ' 출산휴가 ', unit: 'day', deductsAnnual: false }, makeCtx('t'))
    expect(result.value).toEqual({
      id: 't-1', name: '출산휴가', unit: 'day', deductsAnnual: false, active: true,
      createdAt: '2026-12-24T09:00:00.000Z', updatedAt: '2026-12-24T09:00:00.000Z',
    })
  })
  it('이름이 없거나 겹치거나 단위가 틀리면 거절한다', () => {
    expect(addLeaveType(baseState(), { name: '', unit: 'day' }, makeCtx()).error).toBe('휴가 종류 이름을 입력해 주세요.')
    expect(addLeaveType(baseState(), { name: '연차', unit: 'day' }, makeCtx()).error).toBe('같은 이름의 휴가 종류가 있습니다.')
    expect(addLeaveType(baseState(), { name: '새', unit: 'hour' }, makeCtx()).error).toBe('단위를 목록에서 선택해 주세요.')
  })
  it('이름과 사용 여부만 바꾸고, 연차 차감·단위는 바꾸지 않는다 (지난 잔여가 달라지지 않도록)', () => {
    const result = updateLeaveType(baseState(), 'family', { name: '경조휴가', active: false, deductsAnnual: true, unit: 'half' }, LATER)
    expect(result.state.leaveTypes.find((t) => t.id === 'family')).toMatchObject({
      name: '경조휴가', active: false, deductsAnnual: false, unit: 'day', updatedAt: '2026-12-25T09:00:00.000Z',
    })
    expect(updateLeaveType(baseState(), 'x', { name: 'a' }, LATER).error).toBe('휴가 종류를 찾을 수 없습니다.')
    expect(updateLeaveType(baseState(), 'family', { name: '병가' }, LATER).error).toBe('같은 이름의 휴가 종류가 있습니다.')
  })
  it('사용 중지한 종류는 입력 목록에서 빠지고 새 기록도 막는다. 지난 기록은 그대로 둔다', () => {
    const off = updateLeaveType(baseState(), 'sick', { name: '병가', active: false }, LATER).state
    expect(activeLeaveTypes(off).map((t) => t.id)).not.toContain('sick')
    const state = { ...off, employees: [employee()] }
    expect(recordLeave(state, { employeeId: 'e1', leaveTypeId: 'sick', startDate: '2026-12-21', endDate: '2026-12-21' }, makeCtx()).error)
      .toBe('사용 중지한 휴가 종류입니다.')
  })
  it('active 값이 없는 예전 데이터는 사용 중으로 본다', () => {
    const old = { ...baseState(), leaveTypes: [{ id: 'annual', name: '연차', deductsAnnual: true, unit: 'day' }] }
    expect(activeLeaveTypes(old)).toHaveLength(1)
  })
})

describe('#5 만든·고친 시각 (DATA-03)', () => {
  it('부서를 만들고 고치면 시각이 남는다', () => {
    const added = addDepartment(baseState(), '설비', makeCtx())
    expect(added.value).toMatchObject({ createdAt: '2026-12-24T09:00:00.000Z', updatedAt: '2026-12-24T09:00:00.000Z' })
    const renamed = renameDepartment(added.state, 'id-1', '설비보전', LATER)
    expect(renamed.state.departments.at(-1).updatedAt).toBe('2026-12-25T09:00:00.000Z')
    expect(setDepartmentActive(baseState(), 'd2', false, LATER).state.departments[1].updatedAt).toBe('2026-12-25T09:00:00.000Z')
  })
  it('역량 항목을 만들고 고치면 시각이 남는다', () => {
    const comp = { name: '품질', category: '공통', scaleMax: 5 }
    const added = addCompetency(baseState(), comp, makeCtx('k'))
    expect(added.value).toMatchObject({ createdAt: '2026-12-24T09:00:00.000Z', updatedAt: '2026-12-24T09:00:00.000Z' })
    expect(updateCompetency(added.state, 'k-1', comp, LATER).state.competencies[0].updatedAt).toBe('2026-12-25T09:00:00.000Z')
  })
  it('기록을 만들 때 고친 시각을 함께 넣고, 취소하면 고친 시각이 바뀐다', () => {
    const made = recordAttendance(withPeople(), { employeeId: 'e1', date: '2026-12-21', type: '출근' }, makeCtx('a'))
    expect(made.value.updatedAt).toBe('2026-12-24T09:00:00.000Z')
    const cancelled = cancelAttendance(made.state, 'a-1', LATER).state.attendance[0]
    expect(cancelled).toMatchObject({ cancelled: true, cancelledAt: '2026-12-25T09:00:00.000Z', updatedAt: '2026-12-25T09:00:00.000Z' })
  })
})
