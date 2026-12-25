import { describe, expect, it } from 'vitest'
import {
  addEmployee, isEmployed, retireEmployee, searchEmployees, updateEmployee,
} from '../../src/domain/employees.js'
import { baseState, employee, makeCtx } from './helpers.js'

const input = {
  empNo: ' A100 ', name: ' 이바다 ', deptId: 'd1', rank: '대리', job: '검사', hireDate: '2025-01-02', employmentType: '정규직', companyEmail: 'a100@example.com',
}

describe('직원 등록 (EMP-01, 02)', () => {
  it('공백을 다듬어 새 직원을 재직 상태로 추가한다', () => {
    const state = baseState()
    const result = addEmployee(state, input, makeCtx())
    expect(result.ok).toBe(true)
    expect(result.value).toMatchObject({ id: 'id-1', empNo: 'A100', name: '이바다', status: '재직', leaveDate: '' })
    expect(state.employees).toHaveLength(0)
    expect(result.state.employees).toHaveLength(1)
  })

  it('사번이 겹치면 대소문자와 관계없이 거절한다', () => {
    const state = { ...baseState(), employees: [employee({ empNo: 'a100' })] }
    const result = addEmployee(state, input, makeCtx())
    expect(result).toEqual({ ok: false, error: '사번 A100은 이미 등록되어 있습니다.' })
  })

  it.each([
    [{ empNo: '' }, '사번을 입력해 주세요.'],
    [{ empNo: 'A 1' }, '사번은 영문, 숫자, 하이픈(-)으로 20자 이내로 입력해 주세요.'],
    [{ name: '' }, '이름을 입력해 주세요.'],
    [{ deptId: 'nope' }, '부서를 선택해 주세요.'],
    [{ deptId: 'd3' }, '사용하지 않는 부서입니다. 다른 부서를 선택해 주세요.'],
    [{ rank: '회장' }, '직급을 목록에서 선택해 주세요.'],
    [{ hireDate: '2025-13-01' }, '입사일을 올바른 날짜로 입력해 주세요.'],
    [{ employmentType: '알바' }, '고용 형태를 목록에서 선택해 주세요.'],
    [{ job: 'x'.repeat(31) }, '직무는 30자 이내로 입력해 주세요.'],
  ])('잘못된 입력 %o 은 거절한다', (patch, message) => {
    expect(addEmployee(baseState(), { ...input, ...patch }, makeCtx()).error).toBe(message)
  })
})

describe('직원 수정·퇴사 (EMP-03)', () => {
  const state = { ...baseState(), employees: [employee(), employee({ id: 'e2', empNo: 'A002', name: '박구름' })] }

  it('자기 사번은 그대로 두고 정보를 고친다', () => {
    const result = updateEmployee(state, 'e1', { ...input, empNo: 'A001', status: '휴직' }, makeCtx())
    expect(result.ok).toBe(true)
    expect(result.state.employees[0]).toMatchObject({ name: '이바다', status: '휴직', updatedAt: '2026-12-24T09:00:00.000Z' })
  })

  it('다른 직원의 사번으로는 바꿀 수 없다', () => {
    expect(updateEmployee(state, 'e1', { ...input, empNo: 'A002' }, makeCtx()).ok).toBe(false)
  })

  it('수정에서는 퇴사 상태로 바꿀 수 없고, 없는 직원은 거절한다', () => {
    expect(updateEmployee(state, 'e1', { ...input, empNo: 'A001', status: '퇴사' }, makeCtx()).error).toBe('상태는 재직 또는 휴직만 고를 수 있습니다. 퇴사는 [퇴사 처리]를 써 주세요.')
    expect(updateEmployee(state, 'x', input, makeCtx()).error).toBe('직원을 찾을 수 없습니다.')
  })

  it('퇴사한 직원은 정보를 고쳐도 퇴사 상태를 유지한다', () => {
    const retired = retireEmployee(state, 'e1', '2026-12-31', makeCtx()).state
    const result = updateEmployee(retired, 'e1', { ...input, empNo: 'A001', status: '재직' }, makeCtx())
    expect(result.state.employees[0].status).toBe('퇴사')
  })

  it('퇴사는 지우지 않고 상태와 퇴사일을 남긴다', () => {
    const result = retireEmployee(state, 'e1', '2026-12-31', makeCtx())
    expect(result.state.employees).toHaveLength(2)
    expect(result.state.employees[0]).toMatchObject({ status: '퇴사', leaveDate: '2026-12-31' })
    expect(isEmployed(result.state.employees[0])).toBe(false)
  })

  it('퇴사일은 입사일보다 빠를 수 없고, 이미 퇴사한 직원은 다시 처리하지 않는다', () => {
    expect(retireEmployee(state, 'e1', '2020-01-01', makeCtx()).error).toBe('퇴사일은 입사일(2024-03-02) 이후여야 합니다.')
    expect(retireEmployee(state, 'e1', 'bad', makeCtx()).error).toBe('퇴사일을 올바른 날짜로 입력해 주세요.')
    const retired = retireEmployee(state, 'e1', '2026-12-31', makeCtx()).state
    expect(retireEmployee(retired, 'e1', '2026-12-31', makeCtx()).error).toBe('이미 퇴사 처리된 직원입니다.')
    expect(retireEmployee(state, 'x', '2026-12-31', makeCtx()).error).toBe('직원을 찾을 수 없습니다.')
  })
})

describe('직원 검색 (EMP-06)', () => {
  const list = [
    employee(),
    employee({ id: 'e2', empNo: 'B002', name: '박구름', deptId: 'd2' }),
    employee({ id: 'e3', empNo: 'A003', name: '최별', status: '퇴사' }),
  ]

  it('이름·사번으로 찾고 부서·상태로 거른다', () => {
    expect(searchEmployees(list, { query: '구름' }).map((e) => e.id)).toEqual(['e2'])
    expect(searchEmployees(list, { query: 'a00' }).map((e) => e.id)).toEqual(['e1', 'e3'])
    expect(searchEmployees(list, { deptId: 'd1' }).map((e) => e.id)).toEqual(['e1', 'e3'])
    expect(searchEmployees(list, { status: '퇴사' }).map((e) => e.id)).toEqual(['e3'])
    expect(searchEmployees(list, { status: 'employed' }).map((e) => e.id)).toEqual(['e1', 'e2'])
    expect(searchEmployees(list, {})).toHaveLength(3)
  })
})

describe('2-0 리뷰 L4 (Step 2-1에서 반영)', () => {
  it('퇴사자는 소속 부서를 사용 중지해도 정보를 고칠 수 있다. 재직자는 다른 부서를 고르게 한다', () => {
    const ctx = makeCtx()
    const added = addEmployee(baseState(), employee({ empNo: 'L4-1' }), ctx)
    const emp = added.value
    const retired = retireEmployee(added.state, emp.id, '2026-06-30', ctx).state
    const closed = { ...retired, departments: retired.departments.map((d) => (d.id === emp.deptId ? { ...d, active: false } : d)) }
    const edit = { ...employee({ empNo: 'L4-1', deptId: emp.deptId }), job: '메모 수정' }
    expect(updateEmployee(closed, emp.id, edit, ctx).ok).toBe(true)
    const active = { ...added.state, departments: closed.departments }
    expect(updateEmployee(active, emp.id, edit, ctx).error).toBe('사용하지 않는 부서입니다. 다른 부서를 선택해 주세요.')
  })
})
