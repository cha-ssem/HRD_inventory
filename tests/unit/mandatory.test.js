import { describe, expect, it } from 'vitest'
import { incompleteEmployeeIds, mandatoryStatus } from '../../src/domain/mandatory.js'
import { baseState, employee } from './helpers.js'

const courses = [
  { id: 'm1', title: '성희롱 예방', mandatory: true, requiredHours: 1, targetDeptIds: [], active: true },
  { id: 'm2', title: '생산 안전', mandatory: true, requiredHours: 2, targetDeptIds: ['d1'], active: true },
  { id: 'j1', title: '직무', mandatory: false, requiredHours: 0, targetDeptIds: [], active: true },
  { id: 'old', title: '폐지', mandatory: true, requiredHours: 1, targetDeptIds: [], active: false },
]
const rec = (employeeId, courseId, hours, extra = {}) => ({ employeeId, courseId, hours, date: '2026-05-01', completed: true, cancelled: false, ...extra })

const state = {
  ...baseState(),
  courses,
  employees: [
    employee({ id: 'e1', deptId: 'd1' }),
    employee({ id: 'e2', empNo: 'A002', deptId: 'd2' }),
    employee({ id: 'e3', empNo: 'A003', deptId: 'd1', status: '퇴사' }),
    employee({ id: 'e4', empNo: 'A004', deptId: 'd1', hireDate: '2027-01-05' }),
  ],
  enrollments: [
    rec('e1', 'm1', 1),
    rec('e1', 'm2', 1),
    rec('e1', 'm2', 1, { date: '2026-09-01' }),
    rec('e2', 'm1', 1, { cancelled: true }),
    rec('e2', 'm1', 1, { date: '2025-05-01' }),
  ],
}

describe('법정 의무교육 점검 (EDU-04)', () => {
  it('사용 중인 의무 과정만, 대상 부서의 그해 재직 직원으로 점검한다', () => {
    const rows = mandatoryStatus(state, 2026)
    expect(rows.map((r) => r.course.id)).toEqual(['m1', 'm2'])
    expect(rows[0].targets.map((e) => e.id)).toEqual(['e1', 'e2'])
    expect(rows[0].incomplete.map((e) => e.id)).toEqual(['e2'])
    expect(rows[1].targets.map((e) => e.id)).toEqual(['e1'])
    expect(rows[1].incomplete).toEqual([])
  })

  it('시간을 합쳐 필요 시간을 채우면 이수로 본다', () => {
    const lacking = { ...state, enrollments: state.enrollments.slice(0, 2) }
    expect(mandatoryStatus(lacking, 2026)[1].incomplete.map((e) => e.id)).toEqual(['e1'])
  })

  it('미이수 과정이 하나라도 있는 직원을 모은다', () => {
    expect(incompleteEmployeeIds(state, 2026)).toEqual(['e2'])
  })
})
