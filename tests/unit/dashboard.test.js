import { describe, expect, it } from 'vitest'
import { dashboardStats, departmentTable } from '../../src/domain/dashboard.js'
import { baseState, employee } from './helpers.js'

const state = {
  ...baseState(),
  employees: [
    employee({ id: 'e1', hireDate: '2026-12-01' }),
    employee({ id: 'e2', deptId: 'd2' }),
    employee({ id: 'e3', status: '퇴사', leaveDate: '2026-12-10' }),
    employee({ id: 'e4', status: '휴직' }),
  ],
  courses: [{ id: 'm1', mandatory: true, active: true, requiredHours: 1, targetDeptIds: [] }],
  enrollments: [{ employeeId: 'e1', courseId: 'm1', date: '2026-03-01', hours: 1, completed: true, cancelled: false }],
  leaves: [
    { employeeId: 'e2', leaveTypeId: 'annual', startDate: '2026-12-23', endDate: '2026-12-24', days: 2, cancelled: false },
    { employeeId: 'e1', leaveTypeId: 'annual', startDate: '2026-12-24', endDate: '2026-12-24', days: 1, cancelled: true },
  ],
}

describe('대시보드 (DASH-01, 02)', () => {
  it('재직 인원, 이번 달 입사·퇴사, 오늘 휴가, 의무교육 미이수를 센다', () => {
    expect(dashboardStats(state, '2026-12-24')).toEqual({
      headcount: 3, hiredThisMonth: 1, leftThisMonth: 1, onLeaveToday: 1, mandatoryIncomplete: 2, year: 2026,
    })
  })

  it('부서별 재직 인원과 올해 교육 시간을 만든다', () => {
    const rows = departmentTable(state, 2026)
    expect(rows).toEqual([
      { dept: state.departments[0], headcount: 2, hours: 1, perPerson: 0.5 },
      { dept: state.departments[1], headcount: 1, hours: 0, perPerson: 0 },
    ])
  })
})
