import { describe, expect, it } from 'vitest'
import { buildSampleState } from '../../src/data/sampleData.js'
import { isValidState } from '../../src/domain/backup.js'
import { dashboardStats } from '../../src/domain/dashboard.js'

describe('샘플 데이터 (DATA-02)', () => {
  const today = '2026-12-24'
  const state = buildSampleState(today)

  it('규칙을 지키는 올바른 상태를 만든다', () => {
    expect(isValidState(state)).toBe(true)
    expect(state.departments).toHaveLength(5)
    expect(state.employees).toHaveLength(30)
    expect(state.courses).toHaveLength(12)
    expect(state.courses.filter((c) => c.mandatory)).toHaveLength(4)
    expect(state.competencies).toHaveLength(6)
    expect(state.cycles.map((c) => c.status)).toEqual(['확정', '확정', '진행'])
  })

  it('대시보드에 보여 줄 값이 고르게 들어 있다', () => {
    const stats = dashboardStats(state, today)
    expect(stats.headcount).toBe(28)
    expect(stats.hiredThisMonth).toBeGreaterThanOrEqual(1)
    expect(stats.leftThisMonth).toBe(1)
    expect(stats.onLeaveToday).toBe(2)
    expect(stats.mandatoryIncomplete).toBeGreaterThan(0)
    expect(stats.mandatoryIncomplete).toBeLessThan(stats.headcount)
    expect(state.attendance.length).toBeGreaterThan(20)
    expect(state.leaves.length).toBeGreaterThan(15)
    expect(state.reviews.length).toBeGreaterThan(50)
  })

  it('같은 날짜면 항상 같은 샘플이 나오고, 주말에도 만들 수 있다', () => {
    expect(buildSampleState(today)).toEqual(state)
    expect(isValidState(buildSampleState('2026-12-26'))).toBe(true)
  })

  it('실제 개인정보 항목을 넣지 않는다', () => {
    const text = JSON.stringify(state)
    expect(text).not.toMatch(/\d{6}-\d{7}/)
    expect(Object.keys(state.employees[0])).not.toContain('residentNo')
  })
})
