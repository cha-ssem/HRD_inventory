// 2-0 리뷰 M1: 백업·저장 데이터의 항목까지 검사한다
import { describe, expect, it } from 'vitest'
import { buildSampleState } from '../../src/data/sampleData.js'
import { parseBackup } from '../../src/domain/backup.js'
import { createEmptyState } from '../../src/domain/defaults.js'
import { stateProblem } from '../../src/domain/stateSchema.js'

const sample = () => buildSampleState('2026-12-24')

describe('M1 데이터 항목 검사', () => {
  it('샘플·빈 상태는 통과한다', () => {
    expect(stateProblem(sample())).toBe('')
    expect(stateProblem(createEmptyState())).toBe('')
  })
  it('예전 형식(시각·사용 여부가 없는 항목)도 통과한다', () => {
    const old = { ...createEmptyState(), departments: [{ id: 'd1', name: '생산', active: true }], leaveTypes: [{ id: 'annual', name: '연차', deductsAnnual: true, unit: 'day' }] }
    expect(stateProblem(old)).toBe('')
  })
  it.each([
    ['employees', { id: 'x' }, '직원 1번째 항목: 사번(empNo)이 없거나 형식이 다릅니다.'],
    ['employees', { ...sample().employees[0], hireDate: '2026-13-01' }, '직원 1번째 항목: 입사일(hireDate)이 없거나 형식이 다릅니다.'],
    ['leaves', { id: 'l', employeeId: 'e', leaveTypeId: 't', startDate: '2026-01-01', endDate: '2026-01-01', days: '1' }, '휴가 1번째 항목: 일수(days)가 없거나 형식이 다릅니다.'],
    ['reviews', { id: 'r', cycleId: 'c', employeeId: 'e', competencyId: 'k' }, '평가 점수 1번째 항목: 점수(score)가 없거나 형식이 다릅니다.'],
    ['ranks', 3, '직급 1번째 항목: 글자가 아닙니다.'],
  ])('%s 항목이 틀리면 어디가 틀렸는지 알려 준다', (key, item, message) => {
    expect(stateProblem({ ...createEmptyState(), [key]: [item] })).toBe(message)
  })
  it('백업 불러오기는 틀린 곳을 안내한다', () => {
    const bad = { ...sample(), employees: [{ id: 'x' }] }
    expect(parseBackup(JSON.stringify(bad)).error).toBe('백업 파일을 불러올 수 없습니다. 직원 1번째 항목: 사번(empNo)이 없거나 형식이 다릅니다.')
  })
  it('목록·설정·형식 번호가 틀려도 알려 준다', () => {
    expect(stateProblem(null)).toBe('데이터 형식이 아닙니다.')
    expect(stateProblem({ ...createEmptyState(), version: 99 })).toBe('데이터 형식 번호(version)가 다릅니다.')
    expect(stateProblem({ ...createEmptyState(), courses: 'x' })).toBe('교육과정 목록이 없습니다.')
    expect(stateProblem({ ...createEmptyState(), settings: {} })).toBe('연차 규칙 설정이 없습니다.')
  })
})
