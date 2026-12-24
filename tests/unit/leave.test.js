import { describe, expect, it } from 'vitest'
import { annualLeaveBalance, annualLeaveGrant, cancelLeave, recordLeave, updateAnnualRule } from '../../src/domain/leave.js'
import { DEFAULT_ANNUAL_RULE } from '../../src/domain/defaults.js'
import { baseState, employee, makeCtx } from './helpers.js'

const rule = DEFAULT_ANNUAL_RULE

describe('연차 발생 (근로기준법 제60조 예시 규칙)', () => {
  it('1년 미만은 만근 1개월마다 1일, 최대 11일', () => {
    expect(annualLeaveGrant('2026-03-02', '2026-03-01', rule).granted).toBe(0)
    expect(annualLeaveGrant('2026-03-02', '2026-06-02', rule)).toEqual({ granted: 3, periodStart: '2026-03-02', periodEnd: '2027-03-01' })
    expect(annualLeaveGrant('2026-01-01', '2026-12-31', rule).granted).toBe(11)
  })

  it('1년 이상은 15일, 3년차부터 2년마다 1일 더하고 최대 25일', () => {
    expect(annualLeaveGrant('2025-03-02', '2026-03-02', rule)).toEqual({ granted: 15, periodStart: '2026-03-02', periodEnd: '2027-03-01' })
    expect(annualLeaveGrant('2023-03-02', '2026-03-02', rule).granted).toBe(16)
    expect(annualLeaveGrant('2021-03-02', '2026-03-02', rule).granted).toBe(17)
    expect(annualLeaveGrant('1990-03-02', '2026-03-02', rule).granted).toBe(25)
  })

  it('1년 미만 월 단위 발생을 끄면 1년 미만은 0일', () => {
    expect(annualLeaveGrant('2026-01-01', '2026-12-31', { ...rule, firstYearMonthly: false }).granted).toBe(0)
  })
})

const state = { ...baseState(), employees: [employee({ hireDate: '2024-03-02' }), employee({ id: 'e2', empNo: 'A002', status: '퇴사' })] }
const entry = { employeeId: 'e1', leaveTypeId: 'annual', startDate: '2026-12-21', endDate: '2026-12-23', note: '' }

describe('휴가 기록 (ATT-02, 04)', () => {
  it('주말을 빼고 일수를 계산한다', () => {
    const result = recordLeave(state, { ...entry, endDate: '2026-12-28' }, makeCtx('l'))
    expect(result.value).toMatchObject({ id: 'l-1', days: 6, leaveTypeId: 'annual', cancelled: false })
  })

  it('반차는 하루만, 0.5일로 센다', () => {
    const half = { ...entry, leaveTypeId: 'half-am', endDate: '2026-12-21' }
    expect(recordLeave(state, half, makeCtx()).value.days).toBe(0.5)
    expect(recordLeave(state, { ...half, endDate: '2026-12-22' }, makeCtx()).error).toBe('반차는 하루만 선택할 수 있습니다.')
  })

  it.each([
    [{ employeeId: 'x' }, '직원을 선택해 주세요.'],
    [{ employeeId: 'e2' }, '퇴사한 직원에게는 기록할 수 없습니다.'],
    [{ leaveTypeId: 'x' }, '휴가 종류를 선택해 주세요.'],
    [{ startDate: '' }, '시작일과 종료일을 올바르게 입력해 주세요.'],
    [{ endDate: '2026-12-20' }, '종료일은 시작일 이후여야 합니다.'],
    [{ startDate: '2026-12-26', endDate: '2026-12-27' }, '선택한 기간에 평일이 없습니다.'],
    [{ startDate: '2024-03-01' }, '입사일(2024-03-02) 이전 날짜에는 기록할 수 없습니다.'],
  ])('잘못된 입력 %o 은 거절한다', (patch, message) => {
    expect(recordLeave(state, { ...entry, ...patch }, makeCtx()).error).toBe(message)
  })

  it('겹치는 휴가는 거절하되, 같은 날 오전·오후 반차는 허용한다', () => {
    const once = recordLeave(state, entry, makeCtx('l')).state
    expect(recordLeave(once, { ...entry, startDate: '2026-12-23', endDate: '2026-12-24' }, makeCtx()).error).toBe('같은 기간에 이미 휴가 기록이 있습니다.')
    const am = recordLeave(state, { ...entry, leaveTypeId: 'half-am', startDate: '2026-12-29', endDate: '2026-12-29' }, makeCtx('h')).state
    expect(recordLeave(am, { ...entry, leaveTypeId: 'half-pm', startDate: '2026-12-29', endDate: '2026-12-29' }, makeCtx()).ok).toBe(true)
    expect(recordLeave(am, { ...entry, leaveTypeId: 'half-am', startDate: '2026-12-29', endDate: '2026-12-29' }, makeCtx()).ok).toBe(false)
  })

  it('취소하면 일수에서 빠진다', () => {
    const once = recordLeave(state, entry, makeCtx('l')).state
    const balance = annualLeaveBalance(once, 'e1', '2026-12-24')
    expect(balance).toMatchObject({ granted: 15, used: 3, remaining: 12, periodStart: '2026-03-02' })
    const cancelled = cancelLeave(once, 'l-1', makeCtx()).state
    expect(annualLeaveBalance(cancelled, 'e1', '2026-12-24').used).toBe(0)
    expect(cancelLeave(cancelled, 'l-1', makeCtx()).error).toBe('이미 취소된 기록입니다.')
  })
})

describe('연차 잔여 (ATT-03)', () => {
  it('연차를 깎는 종류만, 지금 연차 기간 안의 것만 센다', () => {
    const leaves = [
      { employeeId: 'e1', leaveTypeId: 'annual', startDate: '2026-04-01', endDate: '2026-04-01', days: 1, cancelled: false },
      { employeeId: 'e1', leaveTypeId: 'half-pm', startDate: '2026-05-01', endDate: '2026-05-01', days: 0.5, cancelled: false },
      { employeeId: 'e1', leaveTypeId: 'sick', startDate: '2026-06-01', endDate: '2026-06-02', days: 2, cancelled: false },
      { employeeId: 'e1', leaveTypeId: 'annual', startDate: '2026-02-01', endDate: '2026-02-01', days: 1, cancelled: false },
    ]
    expect(annualLeaveBalance({ ...state, leaves }, 'e1', '2026-12-24')).toMatchObject({ used: 1.5, remaining: 13.5 })
    expect(annualLeaveBalance(state, 'x', '2026-12-24')).toBeNull()
  })
})

describe('연차 규칙 설정', () => {
  it('숫자 범위를 확인하고 저장한다', () => {
    const result = updateAnnualRule(baseState(), { firstYearMonthly: false, base: '16', addEveryYears: '2', max: '25' }, makeCtx())
    expect(result.state.settings.annualLeaveRule).toEqual({ firstYearMonthly: false, base: 16, addEveryYears: 2, max: 25 })
    expect(updateAnnualRule(baseState(), { base: '0', addEveryYears: '2', max: '25' }, makeCtx()).error).toBe('기본 일수는 1~30 사이로 입력해 주세요.')
    expect(updateAnnualRule(baseState(), { base: '15', addEveryYears: '0', max: '25' }, makeCtx()).error).toBe('가산 주기는 1~10년 사이로 입력해 주세요.')
    expect(updateAnnualRule(baseState(), { base: '15', addEveryYears: '2', max: '10' }, makeCtx()).error).toBe('최대 일수는 기본 일수 이상, 60 이하로 입력해 주세요.')
  })
})

describe('Step 2-1 연차 규칙을 고친 시각', () => {
  it('연차 규칙을 저장하면 설정의 고친 시각이 남는다', () => {
    const ctx = { newId: () => 'x', now: () => '2026-12-25T00:00:00.000Z' }
    const result = updateAnnualRule(baseState(), { firstYearMonthly: true, base: '15', addEveryYears: '2', max: '25' }, ctx)
    expect(result.state.settings.updatedAt).toBe('2026-12-25T00:00:00.000Z')
  })
})
