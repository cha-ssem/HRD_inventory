import { describe, expect, it } from 'vitest'
import {
  addDays, addYears, fullMonthsBetween, fullYearsBetween, isValidDate, monthOf, rangesOverlap, toISODate, weekdaysBetween, yearOf,
} from '../../src/domain/dates.js'

describe('날짜', () => {
  it('YYYY-MM-DD 형식의 실제 날짜만 올바르다', () => {
    expect(isValidDate('2026-12-24')).toBe(true)
    expect(isValidDate('2026-02-30')).toBe(false)
    expect(isValidDate('2026-1-5')).toBe(false)
    expect(isValidDate('')).toBe(false)
    expect(isValidDate(null)).toBe(false)
  })

  it('로컬 날짜를 ISO 문자열로 바꾼다', () => {
    expect(toISODate(new Date(2026, 0, 5))).toBe('2026-01-05')
  })

  it('날짜를 더하고 해를 더한다 (2월 29일은 28일로)', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addYears('2024-02-29', 1)).toBe('2025-02-28')
    expect(addYears('2020-05-10', 3)).toBe('2023-05-10')
  })

  it('만 연수와 만 개월 수를 센다', () => {
    expect(fullYearsBetween('2020-05-10', '2026-05-09')).toBe(5)
    expect(fullYearsBetween('2020-05-10', '2026-05-10')).toBe(6)
    expect(fullYearsBetween('2026-05-10', '2026-01-01')).toBe(0)
    expect(fullMonthsBetween('2026-01-31', '2026-03-30')).toBe(1)
    expect(fullMonthsBetween('2026-01-15', '2026-03-15')).toBe(2)
    expect(fullMonthsBetween('2026-03-15', '2026-01-15')).toBe(0)
  })

  it('주말을 뺀 평일 수를 센다', () => {
    expect(weekdaysBetween('2026-12-21', '2026-12-27')).toBe(5)
    expect(weekdaysBetween('2026-12-26', '2026-12-26')).toBe(0)
    expect(weekdaysBetween('2026-12-28', '2026-12-21')).toBe(0)
  })

  it('기간이 겹치는지 확인한다', () => {
    expect(rangesOverlap(['2026-01-01', '2026-01-03'], ['2026-01-03', '2026-01-05'])).toBe(true)
    expect(rangesOverlap(['2026-01-01', '2026-01-02'], ['2026-01-03', '2026-01-05'])).toBe(false)
  })

  it('연도와 월을 꺼낸다', () => {
    expect(yearOf('2026-12-24')).toBe(2026)
    expect(monthOf('2026-12-24')).toBe('2026-12')
  })
})
