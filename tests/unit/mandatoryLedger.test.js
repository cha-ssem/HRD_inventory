// 법정 의무교육 대장 (src/domain/mandatoryLedger.js, Step 5)
import { describe, expect, it } from 'vitest'
import { buildSampleState } from '../../src/data/sampleData.js'
import { mandatoryStatus } from '../../src/domain/mandatory.js'
import { ledgerCsv, mandatoryLedger } from '../../src/domain/mandatoryLedger.js'
import { baseState, employee } from './helpers.js'

const course = { id: 'c1', title: '안전교육', mandatory: true, active: true, requiredHours: 6, hours: 3, targetDeptIds: ['d1'] }
const record = (id, employeeId, date, extra = {}) => ({ id, employeeId, courseId: 'c1', date, hours: 3, completed: true, cancelled: false, createdAt: 't', ...extra })
const state = () => ({
  ...baseState(),
  courses: [course],
  employees: [
    employee({ id: 'e2', empNo: 'A002', name: '나' }),
    employee({ id: 'e1', empNo: 'A001', name: '가' }),
    employee({ id: 'e3', empNo: 'A003', name: '다', status: '퇴사', leaveDate: '2026-08-01' }),
    employee({ id: 'e4', empNo: 'A004', name: '라', deptId: 'd2' }),
    employee({ id: 'e5', empNo: 'A005', name: '마', status: '퇴사', leaveDate: '2026-02-01' }),
    employee({ id: 'e6', empNo: 'A006', name: '바', status: '휴직' }),
  ],
  enrollments: [
    record('r2', 'e1', '2026-09-02'), record('r1', 'e1', '2026-03-05'), record('r3', 'e2', '2026-03-05'),
    record('r4', 'e2', '2026-09-02', { cancelled: true }), record('r5', 'e2', '2025-09-02'), record('r6', 'e2', '2026-10-01', { completed: false }),
    record('r7', 'e3', '2026-03-05'), record('r8', 'e4', '2026-03-05', { hours: 6 }),
  ],
})

describe('의무교육 대장', () => {
  it('나눠 들은 교육일을 모두 적고 시간을 더한다. 취소·미이수·다른 해 기록은 뺀다', () => {
    const { rows } = mandatoryLedger(state(), 2026, 'c1')
    expect(rows.find((r) => r.employee.id === 'e1')).toMatchObject({ dates: ['2026-03-05', '2026-09-02'], hours: 6, done: true, note: '' })
    expect(rows.find((r) => r.employee.id === 'e2')).toMatchObject({ dates: ['2026-03-05'], hours: 3, done: false })
  })
  it('부서·사번 순으로 쓰고, 교육받은 퇴사자와 대상 외 직원은 뒤에 비고와 함께 적는다', () => {
    const { rows } = mandatoryLedger(state(), 2026, 'c1')
    expect(rows.map((r) => [r.employee.empNo, r.note])).toEqual([['A001', ''], ['A002', ''], ['A006', '휴직'], ['A003', '퇴사'], ['A004', '대상 외']])
  })
  it('이수율에는 대상 직원만 센다', () => {
    expect(mandatoryLedger(state(), 2026, 'c1').summary).toEqual({ targets: 3, done: 1, incomplete: 2, rate: 33.3 })
  })
  it('대상이 없으면 이수율을 0%로 꾸미지 않고 비운다', () => {
    expect(mandatoryLedger({ ...state(), employees: [] }, 2026, 'c1').summary).toEqual({ targets: 0, done: 0, incomplete: 0, rate: null })
  })
  it('없는 과정이나 의무교육이 아닌 과정은 만들지 않는다', () => {
    expect(mandatoryLedger(state(), 2026, 'none')).toBeNull()
    expect(mandatoryLedger({ ...state(), courses: [{ ...course, mandatory: false }] }, 2026, 'c1')).toBeNull()
  })
  it('의무교육 점검 화면·대시보드와 같은 숫자가 나온다', () => {
    const sample = buildSampleState('2026-12-24')
    mandatoryStatus(sample, 2026).forEach(({ course: c, targets, incomplete }) => {
      expect(mandatoryLedger(sample, 2026, c.id).summary).toMatchObject({ targets: targets.length, incomplete: incomplete.length })
    })
  })
  it('CSV로 내려받는다', () => {
    const lines = ledgerCsv(state(), 2026, 'c1').replace('\uFEFF', '').split('\r\n')
    expect(lines[0]).toBe('번호,부서,사번,이름,직급,교육일,이수 시간,이수 여부,비고')
    expect(lines[1]).toBe('1,생산,A001,가,사원,2026-03-05 / 2026-09-02,6,이수,')
    expect(lines).toHaveLength(6)
  })
})
