import { describe, expect, it } from 'vitest'
import { EMPLOYEE_CSV_HEADER, importEmployeesCsv } from '../../src/domain/employeeImport.js'
import { baseState, employee, makeCtx } from './helpers.js'

const header = EMPLOYEE_CSV_HEADER.join(',')

describe('직원 CSV 일괄 등록 (EMP-05)', () => {
  it('부서 이름으로 찾아 등록하고, 틀린 줄은 줄 번호와 이유를 알려 준다', () => {
    const text = [
      header,
      'A100,이바다,생산,대리,검사,2025-01-02,정규직,m0@example.com',
      'A101,,생산,사원,,2025-01-02,정규직,m1@example.com',
      'A102,오솔,없는부서,사원,,2025-01-02,정규직,m2@example.com',
      'A001,중복,품질,사원,,2025-01-02,정규직,m3@example.com',
    ].join('\n')
    const state = { ...baseState(), employees: [employee()] }
    const result = importEmployeesCsv(state, text, makeCtx('n'))
    expect(result.ok).toBe(true)
    expect(result.value.added).toBe(1)
    expect(result.value.errors).toEqual([
      '3번째 줄: 이름을 입력해 주세요.',
      '4번째 줄: 부서 「없는부서」를 찾을 수 없습니다.',
      '5번째 줄: 사번 A001은 이미 등록되어 있습니다.',
    ])
    expect(result.state.employees.at(-1)).toMatchObject({ empNo: 'A100', deptId: 'd1' })
  })

  it('머리글이 다르거나 내용이 없으면 거절한다', () => {
    expect(importEmployeesCsv(baseState(), '이름,사번\nx,y', makeCtx()).error).toBe(`첫 줄은 「${header}」이어야 합니다.`)
    expect(importEmployeesCsv(baseState(), header, makeCtx()).error).toBe('등록할 직원이 없습니다.')
    expect(importEmployeesCsv(baseState(), '', makeCtx()).error).toBe(`첫 줄은 「${header}」이어야 합니다.`)
  })
})

describe('2-0 리뷰 L3 엑셀이 붙인 빈 칸', () => {
  it('첫 줄과 각 줄 끝의 빈 칸은 무시한다', () => {
    const state = { ...baseState(), employees: [] }
    const text = '사번,이름,부서,직급,직무,입사일,고용형태,회사메일,개인메일,,\r\nT1,가나,생산,사원,조립,2024-01-02,정규직,t1@example.com,,,\r\n'
    const result = importEmployeesCsv(state, text, makeCtx())
    expect(result.ok).toBe(true)
    expect(result.value).toEqual({ added: 1, errors: [] })
  })
  it('빈 칸이 아닌 다른 칸이 더 있으면 여전히 양식 오류다', () => {
    const text = '사번,이름,부서,직급,직무,입사일,고용형태,회사메일,개인메일,메모\r\nT1,가나,생산,사원,조립,2024-01-02,정규직,t1@example.com,,x'
    expect(importEmployeesCsv(baseState(), text, makeCtx()).ok).toBe(false)
  })
})
