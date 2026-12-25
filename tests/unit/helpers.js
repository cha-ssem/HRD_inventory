import { createEmptyState } from '../../src/domain/defaults.js'

// 검사마다 같은 번호·시각이 나오도록 고정한 도움 함수
export const makeCtx = (prefix = 'id') => {
  const counter = { n: 0 }
  return {
    newId: () => {
      counter.n += 1
      return `${prefix}-${counter.n}`
    },
    now: () => '2026-12-24T09:00:00.000Z',
  }
}

export const baseState = () => ({
  ...createEmptyState(),
  departments: [
    { id: 'd1', name: '생산', active: true },
    { id: 'd2', name: '품질', active: true },
    { id: 'd3', name: '폐지부서', active: false },
  ],
})

export const employee = (overrides = {}) => ({
  id: 'e1',
  empNo: 'A001',
  name: '김하늘',
  deptId: 'd1',
  rank: '사원',
  job: '조립',
  hireDate: '2024-03-02',
  leaveDate: '',
  employmentType: '정규직',
  companyEmail: 'a001@example.com',
  personalEmail: '',
  status: '재직',
  createdAt: 't',
  updatedAt: 't',
  ...overrides,
})
