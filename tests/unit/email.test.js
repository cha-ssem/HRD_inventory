import { describe, expect, it } from 'vitest'
import { isEmail } from '../../src/domain/email.js'
import { importEmployeesCsv, EMPLOYEE_CSV_HEADER } from '../../src/domain/employeeImport.js'
import { addEmployee, retireEmployee, searchEmployees, updateEmployee } from '../../src/domain/employees.js'
import { stateProblem } from '../../src/domain/stateSchema.js'
import { baseState, employee, makeCtx } from './helpers.js'

const old = () => {
  const { companyEmail, personalEmail, ...rest } = employee()
  return { ...baseState(), employees: [rest] }
}
const fresh = (patch = {}) => employee({ id: undefined, empNo: 'B1', companyEmail: 'b1@example.com', ...patch })
const add = (state, patch) => addEmployee(state, fresh(patch), makeCtx())

describe('메일 형식', () => {
  it.each(['a@example.com', 'first.last+hr@mail.example.co.kr'])('%s 는 맞다', (v) => expect(isEmail(v)).toBe(true))
  it.each(['', 'a', 'a@', 'a@b', 'a b@example.com', 'a@example.com,b@example.com', 'a@example.com\nb', '<a@example.com>', `${'a'.repeat(95)}@example.com`])('%j 는 틀리다', (v) => expect(isEmail(v)).toBe(false))
})

describe('직원의 회사메일(필수)과 개인메일(선택)', () => {
  it('공백을 다듬어 저장하고, 개인메일은 비워도 된다', () => {
    expect(add(baseState(), { companyEmail: ' b1@example.com ', personalEmail: '' }).value).toMatchObject({ companyEmail: 'b1@example.com', personalEmail: '' })
    expect(add(baseState(), { personalEmail: 'me@example.net' }).value.personalEmail).toBe('me@example.net')
  })
  it('회사메일이 없거나 형식이 틀리거나 두 메일이 같으면 거절한다', () => {
    expect(add(baseState(), { companyEmail: '' }).error).toBe('회사메일을 입력해 주세요.')
    expect(add(baseState(), { companyEmail: 'abc' }).error).toMatch(/^회사메일 형식/)
    expect(add(baseState(), { personalEmail: 'abc' }).error).toMatch(/^개인메일 형식/)
    expect(add(baseState(), { personalEmail: 'B1@example.com' }).error).toMatch(/회사메일과 같습니다/)
  })
  it('다른 직원의 회사메일은 대소문자가 달라도 막고, 퇴사한 직원의 주소는 쓸 수 있다', () => {
    const state = { ...baseState(), employees: [employee({ companyEmail: 'b1@example.com' })] }
    expect(add(state, { companyEmail: 'B1@EXAMPLE.com' }).error).toBe('회사메일 B1@EXAMPLE.com은 김하늘(A001) 님이 쓰고 있습니다.')
    expect(add(retireEmployee(state, 'e1', '2026-01-05', makeCtx()).state, {}).ok).toBe(true)
    expect(updateEmployee(state, 'e1', { ...state.employees[0], job: '포장' }, makeCtx()).ok).toBe(true)
  })
  it('메일 칸이 생기기 전 직원도 열리고, 고칠 때 회사메일을 넣게 한다. 퇴사자는 비워도 된다', () => {
    const state = old()
    expect(stateProblem(state)).toBe('')
    expect(updateEmployee(state, 'e1', state.employees[0], makeCtx()).error).toBe('회사메일을 입력해 주세요.')
    const retired = retireEmployee(state, 'e1', '2026-01-05', makeCtx())
    expect(retired.ok).toBe(true)
    expect(updateEmployee(retired.state, 'e1', { ...retired.state.employees[0], job: '포장' }, makeCtx()).ok).toBe(true)
    expect(stateProblem({ ...state, employees: [{ ...state.employees[0], companyEmail: 1 }] })).toMatch(/회사메일/)
  })
  it('회사메일이 있는 직원과 없는 직원을 거른다', () => {
    const list = [employee({ id: 'a' }), old().employees[0]]
    expect(searchEmployees(list, { mail: 'none' }).map((e) => e.id)).toEqual(['e1'])
    expect(searchEmployees(list, { mail: 'set' }).map((e) => e.id)).toEqual(['a'])
    expect(searchEmployees(list, {})).toHaveLength(2)
  })
  it('CSV로 가져온다. 회사메일이 빠진 줄은 이유를 알려 준다', () => {
    const line = (no, mails) => `${no},이름,생산,사원,조립,2024-01-02,정규직,${mails}`
    const text = [EMPLOYEE_CSV_HEADER.join(','), line('T1', 't1@example.com,'), line('T2', 't2@example.com,me@example.net'), line('T3', ','), line('T4', 'T1@example.com,')].join('\n')
    const { state, value } = importEmployeesCsv({ ...baseState(), employees: [] }, text, makeCtx())
    expect(state.employees.map((e) => [e.companyEmail, e.personalEmail])).toEqual([['t1@example.com', ''], ['t2@example.com', 'me@example.net']])
    expect(value.errors).toEqual(['4번째 줄: 회사메일을 입력해 주세요.', '5번째 줄: 회사메일 T1@example.com은 이름(T1) 님이 쓰고 있습니다.'])
  })
})
