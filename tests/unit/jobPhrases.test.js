// 증명서의 담당 업무 제안 (src/domain/jobPhrases.js, jobPhraseTable.js)
import { describe, expect, it } from 'vitest'
import { INDUSTRIES, updateCompany } from '../../src/domain/company.js'
import { cancelIssuance, createIssuance } from '../../src/domain/issuances.js'
import { COMMON_PHRASES, INDUSTRY_PHRASES } from '../../src/domain/jobPhraseTable.js'
import { needsIndustry, suggestJobs } from '../../src/domain/jobPhrases.js'
import { stateProblem } from '../../src/domain/stateSchema.js'
import { baseState, employee, makeCtx } from './helpers.js'

const TODAY = '2026-12-25'
const COMPANY = { name: '가상제조', ceo: '홍길동', address: '', phone: '' }
const withIndustry = (industry, emp = {}) => ({
  ...baseState(), employees: [employee(emp), employee({ id: 'e2', empNo: 'A2', ...emp })], settings: { ...baseState().settings, company: { ...COMPANY, industry } },
})
const suggest = (industry, emp) => { const state = withIndustry(industry, emp); return suggestJobs(state, state.employees[0]) }
const issue = (state, jobText, ctx = makeCtx(), employeeId = 'e1') =>
  createIssuance(state, { employeeId, type: '재직증명서', items: ['job'], jobText }, TODAY, ctx)

describe('업종', () => {
  it('목록에 있는 업종만 저장하고, 비워 둘 수 있다', () => {
    expect(updateCompany(baseState(), { ...COMPANY, industry: '제조업' }, makeCtx()).state.settings.company.industry).toBe('제조업')
    expect(updateCompany(baseState(), COMPANY, makeCtx()).state.settings.company.industry).toBe('')
    expect(updateCompany(baseState(), { ...COMPANY, industry: '없는업종' }, makeCtx()).ok).toBe(false)
    expect(stateProblem(withIndustry('제조업'))).toBe('')
    expect(stateProblem({ ...baseState(), settings: { ...baseState().settings, company: COMPANY } })).toBe('')
    expect(stateProblem(withIndustry(3))).toMatch(/회사 정보/)
  })
  it('업종은 발급한 증명서에 남기지 않는다', () => {
    expect(JSON.stringify(issue(withIndustry('제조업'), '제품 조립').value)).not.toContain('제조업')
  })
})

describe('문구 표', () => {
  it('직무마다 서로 다른 문구 세 개가 있고, 한 줄에 들어가게 25자를 넘지 않는다', () => {
    expect(Object.keys(INDUSTRY_PHRASES)).toEqual(INDUSTRIES.filter((name) => name !== '기타'))
    for (const table of [COMMON_PHRASES, ...Object.values(INDUSTRY_PHRASES)]) {
      for (const [job, phrases] of Object.entries(table)) {
        expect({ job, count: new Set(phrases).size }).toEqual({ job, count: 3 })
        expect(phrases.every((text) => text.length <= 25) || phrases).toBe(true)
      }
    }
  })
})

describe('담당 업무 제안', () => {
  it('업종과 직무에 맞는 문구 세 개를 제안한다', () => {
    expect(suggest('제조업', { job: '조립' })).toEqual(['부품 체결 및 완제품 조립', '조립 상태·작동 확인 및 불량 선별', '조립 부품 준비 및 작업일지 작성'])
    expect(suggest('의료·복지업', { job: '검사' })).not.toEqual(suggest('제조업', { job: '검사' }))
  })
  it('직무 이름에 낱말이 들어 있으면 찾고, 더 긴 낱말을 먼저 본다', () => {
    expect(suggest('제조업', { job: '제품 조립 담당' })).toEqual(suggest('제조업', { job: '조립' }))
    expect(suggest('제조업', { job: '품질보증' })).toEqual(INDUSTRY_PHRASES.제조업.품질보증)
  })
  it('어느 회사에나 있는 직무는 업종과 상관없이 같다', () => {
    expect(suggest('건설업', { job: '회계' })).toEqual(COMMON_PHRASES.회계)
    expect(suggest('', { job: '회계' })).toEqual(COMMON_PHRASES.회계)
  })
  it('표에 없는 직무는 부서와 직무로 만들고, 직무가 비어 있으면 제안하지 않는다', () => {
    expect(suggest('제조업', { job: '도금' })).toEqual(['도금 업무', '생산 부서 도금 업무', '도금 및 관련 업무'])
    expect(suggest('', { job: '조립' })[0]).toBe('조립 업무')
    expect(suggest('제조업', { job: '' })).toEqual([])
  })
  it('같은 직무로 직접 적어 발급한 문구가 맨 앞에 나오고, 취소한 것은 빼며, 세 개를 넘지 않는다', () => {
    const ctx = makeCtx()
    const first = issue(withIndustry('제조업', { job: '조립' }), '모터 조립 및 포장', ctx, 'e2')
    const list = suggestJobs(first.state, first.state.employees[0])
    expect(list).toEqual(['모터 조립 및 포장', '부품 체결 및 완제품 조립', '조립 상태·작동 확인 및 불량 선별'])
    const cancelled = cancelIssuance(first.state, first.value.id, ctx).state
    expect(suggestJobs(cancelled, cancelled.employees[0])[0]).toBe('부품 체결 및 완제품 조립')
    const other = { ...first.state, employees: [employee({ job: '검사' }), first.state.employees[1]] }
    expect(suggestJobs(other, other.employees[0])).not.toContain('모터 조립 및 포장')
  })
})

describe('업종 안내', () => {
  const needs = (industry, job) => { const state = withIndustry(industry, { job }); return needsIndustry(state, state.employees[0]) }
  it('업종이 비어 있고, 고르면 문구가 더 구체적으로 바뀌는 직무에만 안내한다', () => {
    expect(needs('', '조립')).toBe(true)
    expect(needs('제조업', '조립')).toBe(false)
    expect(needs('기타', '조립')).toBe(false)
    expect(needs('', '회계')).toBe(false)
    expect(needs('', '도금')).toBe(false)
    expect(needs('', '')).toBe(false)
  })
})

describe('고른 문구로 발급', () => {
  it('고른 문구가 증명서에 남고 직원의 직무는 그대로다', () => {
    const { state, value } = issue(withIndustry('제조업'), ' 제품 조립 ')
    expect(value.content.job).toBe('제품 조립')
    expect(state.employees[0].job).toBe('조립')
  })
  it('담당 업무를 넣기로 하고 비워 두거나 50자를 넘으면 발급하지 않는다', () => {
    expect(issue(withIndustry('제조업'), ' ').error).toMatch(/담당 업무/)
    expect(issue(withIndustry('제조업'), '가'.repeat(51)).ok).toBe(false)
    expect(createIssuance(withIndustry('제조업'), { employeeId: 'e1', type: '재직증명서', items: [], jobText: '' }, TODAY, makeCtx()).ok).toBe(true)
  })
})
