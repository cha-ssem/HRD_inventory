// 증명서 발급 규칙 (src/domain/issuances.js, issueDocument.js, company.js)
import { describe, expect, it } from 'vitest'
import { parseBackup } from '../../src/domain/backup.js'
import { companyProblem, updateCompany } from '../../src/domain/company.js'
import { createEmptyState } from '../../src/domain/defaults.js'
import { documentRows, durationText, statementOf } from '../../src/domain/issueDocument.js'
import {
  availableTypes, cancelIssuance, createIssuance, defaultItems, draftIssuance, duplicateNumbers, searchIssuances,
} from '../../src/domain/issuances.js'
import { stateProblem } from '../../src/domain/stateSchema.js'
import { baseState, employee, makeCtx } from './helpers.js'

const TODAY = '2026-12-25'
const COMPANY = { name: '가상제조', ceo: '홍길동', address: '가상시 샘플로 1', phone: '000-0000-0000' }
const left = employee({ id: 'e2', empNo: 'A002', name: '이바다', status: '퇴사', leaveDate: '2026-03-01' })
const ready = (extra = {}) => ({ ...baseState(), employees: [employee(), left], settings: { ...baseState().settings, company: COMPANY }, ...extra })
const INPUT = { employeeId: 'e1', type: '재직증명서', items: ['dept', 'rank'], purpose: ' 은행 제출용 ', submitTo: '' }
const issue = (state, input = {}, ctx = makeCtx(), today = TODAY) => createIssuance(state, { ...INPUT, ...input }, today, ctx)

describe('회사 정보', () => {
  it('회사명과 대표자가 있어야 저장하고, 앞뒤 빈칸은 지운다', () => {
    const saved = updateCompany(baseState(), { ...COMPANY, name: ' 가상제조 ' }, makeCtx())
    expect(saved.state.settings).toMatchObject({ company: COMPANY, updatedAt: '2026-12-24T09:00:00.000Z' })
    expect(saved.state.settings.annualLeaveRule).toEqual(baseState().settings.annualLeaveRule)
    expect(updateCompany(baseState(), { ...COMPANY, name: ' ' }, makeCtx()).ok).toBe(false)
    expect(updateCompany(baseState(), { ...COMPANY, ceo: '' }, makeCtx()).ok).toBe(false)
    expect(updateCompany(baseState(), { ...COMPANY, phone: '전화' }, makeCtx()).ok).toBe(false)
  })
  it('비어 있으면 발급을 막고 설정으로 안내한다', () => {
    expect(companyProblem(baseState())).toMatch(/설정/)
    expect(issue(ready({ settings: baseState().settings })).error).toMatch(/회사명/)
  })
})

describe('고를 수 있는 증명서', () => {
  it('재직·휴직은 재직·경력, 퇴사는 경력·퇴직', () => {
    expect(availableTypes(employee(), TODAY)).toEqual(['재직증명서', '경력증명서'])
    expect(availableTypes(employee({ status: '휴직' }), TODAY)).toEqual(['재직증명서', '경력증명서'])
    expect(availableTypes(left, TODAY)).toEqual(['경력증명서', '퇴직증명서'])
  })
  it('퇴사일이 아직 오지 않았으면 재직 중으로 보고, 입사 전이면 발급하지 않는다', () => {
    expect(availableTypes({ ...left, leaveDate: '2026-12-31' }, TODAY)).toEqual(['재직증명서', '경력증명서'])
    expect(availableTypes(employee({ hireDate: '2027-01-04' }), TODAY)).toEqual([])
    expect(issue(ready(), { employeeId: 'e2' }).ok).toBe(false)
    expect(issue(ready(), { type: '없는증명서' }).ok).toBe(false)
    expect(issue(ready(), { employeeId: 'x' }).ok).toBe(false)
  })
})

describe('발급', () => {
  it('번호는 해마다 1번부터, 취소한 번호는 다시 쓰지 않는다', () => {
    const ctx = makeCtx()
    const first = issue(ready(), {}, ctx)
    expect(first.value).toMatchObject({ number: '2026-001', issuedOn: TODAY, purpose: '은행 제출용', cancelled: false })
    const cancelled = cancelIssuance(first.state, first.value.id, ctx)
    expect(cancelled.state.issuances[0]).toMatchObject({ number: '2026-001', cancelled: true })
    expect(cancelIssuance(cancelled.state, first.value.id, ctx).ok).toBe(false)
    const second = issue(cancelled.state, {}, ctx)
    expect(second.value.number).toBe('2026-002')
    expect(issue(second.state, {}, ctx, '2027-01-02').value.number).toBe('2027-001')
  })
  it('고른 항목만 담고, 나중에 직원 정보가 바뀌어도 발급한 내용은 그대로다', () => {
    const { state, value } = issue(ready())
    expect(value.content).toEqual({ name: '김하늘', hireDate: '2024-03-02', leaveDate: '', dept: '생산', rank: '사원', company: COMPANY })
    const moved = { ...state, employees: [employee({ rank: '부장', deptId: 'd2' })] }
    expect(moved.issuances[0].content.rank).toBe('사원')
    expect(defaultItems('경력증명서')).toEqual(['dept', 'rank', 'job'])
    expect(defaultItems('퇴직증명서')).toEqual([])
  })
  it('생년월일과 주소는 넘겨도 저장하지 않는다', () => {
    const { value } = issue(ready(), { birth: '1990-01-01', address: '비밀 주소' })
    expect(JSON.stringify(value)).not.toMatch(/1990|비밀/)
  })
  it('용도와 제출처는 50자까지', () => {
    expect(issue(ready(), { purpose: '가'.repeat(51) }).ok).toBe(false)
    expect(issue(ready(), { submitTo: '가'.repeat(51) }).ok).toBe(false)
  })
  it('원래 상태는 바꾸지 않는다', () => {
    const state = ready()
    issue(state)
    expect(state.issuances).toEqual([])
  })
  it('두 PC에서 같은 번호가 나오면 찾아낸다', () => {
    const list = [{ number: '2026-001' }, { number: '2026-002' }, { number: '2026-001' }]
    expect([...duplicateNumbers(list)]).toEqual(['2026-001'])
  })
  it('대장은 최근 번호부터, 이름·번호·용도와 종류·연도로 찾는다', () => {
    const ctx = makeCtx()
    const one = issue(ready(), {}, ctx).state
    const { state } = issue(one, { employeeId: 'e2', type: '퇴직증명서', purpose: '' }, ctx)
    const numbers = (filters) => searchIssuances(state.issuances, filters).map((r) => r.number)
    expect(numbers({})).toEqual(['2026-002', '2026-001'])
    expect(numbers({ query: '이바다' })).toEqual(['2026-002'])
    expect(numbers({ query: '은행' })).toEqual(['2026-001'])
    expect(numbers({ type: '퇴직증명서' })).toEqual(['2026-002'])
    expect(numbers({ year: '2025' })).toEqual([])
  })
})

describe('문서 내용', () => {
  const draft = (input) => draftIssuance(ready(), { ...INPUT, ...input }, TODAY)
  it('재직증명서는 현재까지의 기간을, 적은 생년월일과 주소를 보여 준다', () => {
    const rows = documentRows(draft({}), { birth: '1990-01-01', address: '가상시' })
    expect(rows).toEqual([
      ['성명', '김하늘'], ['생년월일', '1990년 1월 1일'], ['주소', '가상시'], ['소속', '생산'], ['직급', '사원'],
      ['재직 기간', '2024년 3월 2일 ~ 현재 (2년 9개월)'], ['용도', '은행 제출용'],
    ])
    expect(statementOf(draft({}))).toBe('위 사람은 위와 같이 재직하고 있음을 증명합니다.')
  })
  it('경력증명서는 재직 중인지에 따라, 퇴직증명서는 입사일과 퇴사일을 적는다', () => {
    expect(statementOf(draft({ type: '경력증명서' }))).toMatch(/근무하고 있음/)
    const career = draft({ employeeId: 'e2', type: '경력증명서', items: ['job'], purpose: '' })
    expect(statementOf(career)).toMatch(/근무하였음/)
    expect(documentRows(career)).toEqual([['성명', '이바다'], ['담당 업무', '조립'], ['근무 기간', '2024년 3월 2일 ~ 2026년 3월 1일 (2년)']])
    const retired = draft({ employeeId: 'e2', type: '퇴직증명서', items: [], purpose: '' })
    expect(documentRows(retired).map(([label]) => label)).toEqual(['성명', '입사일', '퇴사일', '근무 기간'])
    expect(statementOf(retired)).toMatch(/퇴직하였음/)
  })
  it('기간은 첫날과 마지막 날을 모두 센다', () => {
    expect(durationText('2024-01-01', '2024-12-31')).toBe('1년')
    expect(durationText('2024-01-01', '2024-02-29')).toBe('2개월')
    expect(durationText('2026-12-20', '2026-12-25')).toBe('6일')
  })
})

describe('저장 형식', () => {
  it('발급 대장이 없던 예전 백업도 받고, 빈 대장을 채운다', () => {
    const { issuances, ...old } = createEmptyState()
    expect(issuances).toEqual([])
    expect(stateProblem(old)).toBe('')
    expect(parseBackup(JSON.stringify(old)).state.issuances).toEqual([])
  })
  it('형식이 다른 발급 기록과 회사 정보는 거절한다', () => {
    const { state } = issue(ready())
    expect(stateProblem(state)).toBe('')
    expect(stateProblem({ ...state, issuances: 'x' })).not.toBe('')
    expect(stateProblem({ ...state, issuances: [{ ...state.issuances[0], content: { name: '김' } }] })).toMatch(/증명서 1번째/)
    expect(stateProblem({ ...state, settings: { ...state.settings, company: { name: 1 } } })).toMatch(/회사 정보/)
  })
})
