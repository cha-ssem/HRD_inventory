import { describe, expect, it } from 'vitest'
import { decodeCsv, parseCsv, toCsv } from '../../src/domain/csv.js'
import { emailCsvRows, MAX_EMAIL_ROWS, planEmails, saveEmails } from '../../src/domain/emailImport.js'
import { baseState, employee, makeCtx } from './helpers.js'

const HEAD = '사번,이름,회사메일,개인메일'
const person = (id, name, companyEmail, patch = {}) => employee({ id, empNo: id.toUpperCase(), name, companyEmail, ...patch })
const state = {
  ...baseState(),
  employees: [person('a', '가나', ''), person('b', '다라', 'b@example.com', { personalEmail: 'b@example.net' }), person('c', '마바', 'c@example.com'), person('z', '사아', 'z@example.com', { status: '퇴사' })],
}
const plan = (lines, from = state) => planEmails(from, [HEAD, ...lines].join('\n')).value
const mails = (value) => value.changes.map((c) => [c.id, c.after.companyEmail, c.after.personalEmail])

describe('메일 한꺼번에 넣기', () => {
  it('새로 넣고 바꾸며, 빈칸과 같은 값은 그대로 둔다', () => {
    const value = plan(['A,가나,a@example.com,', 'b, 다 라 ,new@example.com,', 'C,마바,,'])
    expect(mails(value)).toEqual([['a', 'a@example.com', ''], ['b', 'new@example.com', 'b@example.net']])
    expect(value).toMatchObject({ same: 1, errors: [] })
    expect(plan(['A,가나,,'])).toEqual({ changes: [], same: 1, errors: [] })
  })
  it('넣을 수 없는 줄은 줄 번호와 이유를 알린다', () => {
    const { changes, errors } = plan(['A,다라,a@example.com,', 'X1,누구,x@example.com,', 'Z,사아,new@example.com,', 'B,다라,abc,', 'C,마바,c1@example.com,', 'C,마바,c2@example.com,', ',이름,q@example.com,', 'A,가나,,only@example.net'])
    expect(changes).toEqual([])
    expect(errors.map((e) => e.split(':')[0])).toEqual([2, 3, 4, 5, 6, 7, 8, 9].map((n) => `${n}번째 줄`))
    for (const [i, word] of [/이름은 가나/, /직원이 없습니다/, /퇴사한/, /형식/, /두 번/, /두 번/, /사번이 비어/, /회사메일을 입력/].entries()) expect(errors[i]).toMatch(word)
  })
  it('두 사람의 주소를 맞바꿀 수 있고, 겹치면 막는다', () => {
    expect(mails(plan(['B,다라,c@example.com,', 'C,마바,b@example.com,']))).toHaveLength(2)
    expect(plan(['A,가나,C@example.com,']).errors[0]).toMatch(/마바\(C\) 님과 겹칩니다/)
    expect(plan(['A,가나,same@example.com,', 'B,다라,same@example.com,']).errors).toHaveLength(2)
    expect(mails(plan(['A,가나,z@example.com,']))).toEqual([['a', 'z@example.com', '']])
    // B가 못 바뀌어 예전 주소가 되살아나면, 그 주소를 받으려던 A도 막는다
    expect(plan(['A,가나,b@example.com,', 'B,다라,c@example.com,'])).toMatchObject({ changes: [], errors: [expect.stringMatching(/^2/), expect.stringMatching(/^3/)] })
  })
  it('엑셀이 사번 앞의 0을 지웠어도 이름이 맞으면 찾는다', () => {
    const zero = { ...baseState(), employees: [employee({ id: 'n', empNo: '0012', name: '영공', companyEmail: '' })] }
    expect(plan(['12,영공,n@example.com,'], zero).changes[0].id).toBe('n')
    expect(plan(['12,다른,n@example.com,'], zero).errors).toHaveLength(1)
  })
  it('내려받은 명단을 그대로 올리면 바뀌는 것이 없고, 퇴사자는 없다', () => {
    const odd = { ...state, employees: [...state.employees, person('-9', '빼기', '+plus@example.com')] }
    const rows = emailCsvRows(odd)
    expect(rows.map((r) => r[0])).not.toContain('Z')
    expect(planEmails(odd, toCsv(rows)).value).toEqual({ changes: [], same: 4, errors: [] })
  })
  it('첫 줄이 다르거나 비었거나 너무 길면 거절한다', () => {
    expect(planEmails(state, '사번,회사메일\nA,a@example.com').error).toMatch(/첫 줄/)
    expect(planEmails(state, '').error).toMatch(/첫 줄/)
    expect(planEmails(state, HEAD).error).toMatch(/직원이 없습니다/)
    expect(planEmails(state, [HEAD, ...Array(MAX_EMAIL_ROWS + 1).fill('A,가나,,')].join('\n')).error).toMatch(/나눠/)
  })
  it('메일만 저장하고, 미리보기 뒤에 직원 정보가 바뀌었으면 저장하지 않는다', () => {
    const text = `${HEAD}\nA,가나,a@example.com,`
    const { changes } = planEmails(state, text).value
    const saved = saveEmails(state, text, changes, makeCtx())
    expect(saved.value).toBe(1)
    expect(saved.state.employees[0]).toEqual({ ...state.employees[0], companyEmail: 'a@example.com', updatedAt: saved.state.employees[0].updatedAt })
    expect(saved.state.employees[0].updatedAt).not.toBe('t')
    expect(saved.state.employees[1]).toBe(state.employees[1])
    const moved = { ...state, employees: state.employees.map((e) => (e.id === 'a' ? { ...e, companyEmail: 'other@example.com' } : e)) }
    expect(saveEmails(moved, text, changes, makeCtx()).error).toMatch(/바뀌었습니다/)
    expect(saveEmails(state, `${HEAD}\nC,마바,,`, [], makeCtx()).ok).toBe(false)
  })
})

describe('엑셀의 일반 CSV', () => {
  it('UTF-8과 한국어 윈도우 글자(CP949)를 모두 읽는다', () => {
    // 「사번,이름」과 「가」 (CP949)
    const old = new Uint8Array([0xbb, 0xe7, 0xb9, 0xf8, 0x2c, 0xc0, 0xcc, 0xb8, 0xa7, 0x0a, 0x31, 0x2c, 0xb0, 0xa1])
    expect(parseCsv(decodeCsv(old))).toEqual([['사번', '이름'], ['1', '가']])
    expect(parseCsv(decodeCsv(new TextEncoder().encode('\uFEFF사번,이름\n1,가')))).toEqual([['사번', '이름'], ['1', '가']])
  })
})
