// 증명서를 발급한 사람 (src/domain/issuances.js, src/data/issuerPref.js)
import { describe, expect, it } from 'vitest'
import { createIssuerPref } from '../../src/data/issuerPref.js'
import { createIssuance, issuerCandidates } from '../../src/domain/issuances.js'
import { documentRows } from '../../src/domain/issueDocument.js'
import { stateProblem } from '../../src/domain/stateSchema.js'
import { baseState, employee, makeCtx } from './helpers.js'

const TODAY = '2026-12-25'
const state = {
  ...baseState(),
  departments: [...baseState().departments, { id: 'd9', name: '경영지원팀', active: true }],
  employees: [employee(), employee({ id: 'e2', empNo: 'A2', name: '이바다', deptId: 'd9', job: '' }), employee({ id: 'e4', empNo: 'A4', name: '강구름', job: '인사 담당' }), employee({ id: 'e3', empNo: 'A3', name: '박나무', deptId: 'd9', status: '퇴사', leaveDate: '2026-01-01' })],
  settings: { ...baseState().settings, company: { name: '가상제조', ceo: '홍길동', address: '', phone: '' } },
}
const issue = (issuerId) => createIssuance(state, { employeeId: 'e1', type: '재직증명서', items: [], issuerId }, TODAY, makeCtx())

describe('발급자', () => {
  it('발급 당시의 부서와 이름이 기록에 남는다', () => {
    const { value, state: next } = issue('e2')
    expect(value.content.issuer).toEqual({ dept: '경영지원팀', name: '이바다' })
    expect(stateProblem(next)).toBe('')
  })
  it('고르지 않으면 적지 않고, 없는 직원, 퇴사한 직원, 다른 업무를 하는 직원이면 발급하지 않는다', () => {
    expect(issue('').value.content).not.toHaveProperty('issuer')
    expect(issue(undefined).ok).toBe(true)
    expect(issue('e3').error).toMatch(/발급자/)
    expect(issue('e1').error).toMatch(/발급자/)
    expect(issue('없음').error).toMatch(/발급자/)
  })
  it('부서나 직무가 경영지원 쪽이고 퇴사하지 않은 직원만 가나다순으로 고를 수 있다', () => {
    expect(issuerCandidates(state).map((e) => e.name)).toEqual(['강구름', '이바다'])
  })
  it('세 증명서 모두 표에서 기간 바로 아래 줄에 나오고, 없으면 줄도 없다', () => {
    const labels = (record) => documentRows(record).map(([label]) => label)
    const record = { ...issue('e2').value, purpose: '제출용' }
    expect(documentRows(record).find(([label]) => label === '발급자')[1]).toBe('경영지원팀 이바다')
    expect(labels(record)).toEqual(['성명', '재직 기간', '발급자', '용도'])
    expect(labels({ ...record, type: '경력증명서' })).toEqual(['성명', '근무 기간', '발급자', '용도'])
    const retired = { ...record, type: '퇴직증명서', content: { ...record.content, leaveDate: '2026-12-01' } }
    expect(labels(retired)).toEqual(['성명', '입사일', '퇴사일', '근무 기간', '발급자', '용도'])
    expect(labels(issue('').value)).not.toContain('발급자')
  })
  it('발급자 형식이 다르면 데이터 검사에서 알린다', () => {
    const { state: next } = issue('e2')
    const broken = { ...next, issuances: next.issuances.map((r) => ({ ...r, content: { ...r.content, issuer: { name: 3 } } })) }
    expect(stateProblem(broken)).toMatch(/증명서/)
  })
})

describe('이 PC의 발급자 기억', () => {
  it('고른 직원을 기억하고, 저장소를 쓸 수 없어도 멈추지 않는다', () => {
    const map = new Map()
    const pref = createIssuerPref({ getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) })
    expect(pref.read()).toBe('')
    pref.save('e2')
    expect(pref.read()).toBe('e2')
    const blocked = createIssuerPref({ getItem: () => { throw new Error('막힘') }, setItem: () => { throw new Error('막힘') } })
    expect(blocked.read()).toBe('')
    expect(() => blocked.save('e2')).not.toThrow()
    expect(createIssuerPref(null).read()).toBe('')
  })
})
