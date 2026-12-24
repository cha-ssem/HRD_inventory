import { describe, expect, it } from 'vitest'
import { addDepartment, addRank, removeRank, renameDepartment, setDepartmentActive } from '../../src/domain/organization.js'
import { baseState, employee, makeCtx } from './helpers.js'

describe('부서·직급 관리 (EMP-04)', () => {
  it('부서를 추가하고 이름이 겹치면 거절한다', () => {
    const result = addDepartment(baseState(), ' 설비 ', makeCtx('d'))
    expect(result.state.departments.at(-1)).toEqual({ id: 'd-1', name: '설비', active: true, createdAt: '2026-12-24T09:00:00.000Z', updatedAt: '2026-12-24T09:00:00.000Z' })
    expect(addDepartment(baseState(), '생산', makeCtx()).error).toBe('같은 이름의 부서가 있습니다.')
    expect(addDepartment(baseState(), ' ', makeCtx()).error).toBe('부서 이름을 입력해 주세요.')
  })

  it('부서 이름을 바꾼다', () => {
    expect(renameDepartment(baseState(), 'd1', '제조', makeCtx()).state.departments[0].name).toBe('제조')
    expect(renameDepartment(baseState(), 'd1', '품질', makeCtx()).error).toBe('같은 이름의 부서가 있습니다.')
    expect(renameDepartment(baseState(), 'x', '새', makeCtx()).error).toBe('부서를 찾을 수 없습니다.')
    expect(renameDepartment(baseState(), 'd1', '', makeCtx()).error).toBe('부서 이름을 입력해 주세요.')
  })

  it('재직 직원이 있는 부서는 사용 중지할 수 없다', () => {
    const state = { ...baseState(), employees: [employee()] }
    expect(setDepartmentActive(state, 'd1', false, makeCtx()).error).toBe('재직 중인 직원이 1명 있어 사용 중지할 수 없습니다.')
    expect(setDepartmentActive(state, 'd2', false, makeCtx()).state.departments[1].active).toBe(false)
    expect(setDepartmentActive(state, 'd3', true, makeCtx()).state.departments[2].active).toBe(true)
    expect(setDepartmentActive(state, 'x', true, makeCtx()).error).toBe('부서를 찾을 수 없습니다.')
  })

  it('직급을 추가하고, 쓰는 직급은 지우지 않는다', () => {
    expect(addRank(baseState(), ' 이사 ', makeCtx()).state.ranks.at(-1)).toBe('이사')
    expect(addRank(baseState(), '사원', makeCtx()).error).toBe('이미 있는 직급입니다.')
    expect(addRank(baseState(), '', makeCtx()).error).toBe('직급 이름을 입력해 주세요.')
    const state = { ...baseState(), employees: [employee({ rank: '사원' })] }
    expect(removeRank(state, '사원', makeCtx()).error).toBe('이 직급을 쓰는 직원이 있어 지울 수 없습니다.')
    expect(removeRank(state, '부장', makeCtx()).state.ranks).not.toContain('부장')
  })
})

describe('Step 2-1 설정을 고친 시각', () => {
  const ctx = { newId: () => 'x', now: () => '2026-12-25T00:00:00.000Z' }
  it('직급을 더하거나 지우면 설정의 고친 시각이 남는다 (시트 연동에서 최신 쪽을 가리는 데 쓴다)', () => {
    expect(addRank(baseState(), '이사', ctx).state.settings.updatedAt).toBe('2026-12-25T00:00:00.000Z')
    expect(removeRank(baseState(), '부장', ctx).state.settings.updatedAt).toBe('2026-12-25T00:00:00.000Z')
  })
})
