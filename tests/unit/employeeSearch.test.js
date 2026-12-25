// 증명서를 발급할 직원 찾기 (src/domain/employeeSearch.js)
import { describe, expect, it } from 'vitest'
import { employeeLabel, findEmployees } from '../../src/domain/employeeSearch.js'
import { baseState, employee } from './helpers.js'

const state = {
  ...baseState(),
  employees: [
    employee({ id: 'e1', empNo: 'HR-01', name: '이바다', deptId: 'd2' }),
    employee({ id: 'e2', empNo: 'HR-02', name: '김하늘', rank: '과장' }),
    employee({ id: 'e3', empNo: 'HR-13', name: '김바다', status: '퇴사', leaveDate: '2026-01-01' }),
  ],
}
const names = (query) => findEmployees(state, query).map((e) => e.name)

describe('직원 찾기', () => {
  it('빈칸이면 모두 가나다순으로 나온다', () => {
    expect(names('')).toEqual(['김바다', '김하늘', '이바다'])
    expect(names('  ')).toHaveLength(3)
  })
  it('이름, 사번, 부서, 직급, 상태로 찾고 영문은 대소문자를 가리지 않는다', () => {
    expect(names('바다')).toEqual(['김바다', '이바다'])
    expect(names('hr-02')).toEqual(['김하늘'])
    expect(names('품질')).toEqual(['이바다'])
    expect(names('과장')).toEqual(['김하늘'])
    expect(names('퇴사')).toEqual(['김바다'])
    expect(names('없는이름')).toEqual([])
  })
  it('띄어 쓰면 모두 맞는 직원만 나온다', () => {
    expect(names('김 생산')).toEqual(['김바다', '김하늘'])
    expect(names('김 과장')).toEqual(['김하늘'])
  })
  it('재직이 아니면 상태를 함께 적는다', () => {
    expect(employeeLabel(state, state.employees[0])).toBe('이바다 (HR-01) · 품질 · 사원')
    expect(employeeLabel(state, state.employees[2])).toBe('김바다 (HR-13) · 생산 · 사원 · 퇴사')
  })
})
