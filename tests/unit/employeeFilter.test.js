// 직원 목록 필터 (EMP-06): 직급, 고용 형태, 입사·퇴사 연도, 직무 검색
import { describe, expect, it } from 'vitest'
import { listEmployees, searchEmployees, yearsIn } from '../../src/domain/employees.js'
import { employee } from './helpers.js'

const list = [
  employee({ id: 'a', empNo: 'A1', name: '가', job: '조립', rank: '대리', employmentType: '정규직', hireDate: '2024-03-02', leaveDate: '' }),
  employee({ id: 'b', empNo: 'A2', name: '나', job: '포장', rank: '사원', employmentType: '계약직', hireDate: '2024-12-31', leaveDate: '' }),
  employee({ id: 'c', empNo: 'A3', name: '다', job: '조립', rank: '대리', employmentType: '계약직', hireDate: '2020-01-01', leaveDate: '2026-01-01', status: '퇴사' }),
  employee({ id: 'd', empNo: 'A4', name: '라', job: '', rank: '사원', employmentType: '정규직', hireDate: '2020-05-01', leaveDate: '2025-12-31', status: '퇴사' }),
]
const ids = (filters) => searchEmployees(list, filters).map((e) => e.id)

describe('직원 목록 필터', () => {
  it('직무로도 찾는다', () => expect(ids({ query: '조립' })).toEqual(['a', 'c']))
  it('직급으로 고른다', () => expect(ids({ rank: '대리' })).toEqual(['a', 'c']))
  it('고용 형태로 고른다', () => expect(ids({ employmentType: '계약직' })).toEqual(['b', 'c']))
  it('입사 연도로 고른다', () => expect(ids({ hireYear: '2024' })).toEqual(['a', 'b']))
  it('퇴사 연도로 고르면 그해 퇴사한 직원만 나온다', () => {
    expect(ids({ leaveYear: '2026' })).toEqual(['c'])
    expect(ids({ status: '퇴사', leaveYear: '2025' })).toEqual(['d'])
  })
  it('여러 조건은 모두 맞아야 한다', () => {
    expect(ids({ rank: '대리', employmentType: '계약직', hireYear: '2020', status: '퇴사' })).toEqual(['c'])
    expect(ids({ rank: '대리', hireYear: '2024', status: '퇴사' })).toEqual([])
  })
  it('연도 목록은 실제 있는 해만 최근 순으로, 빈 날짜는 뺀다', () => {
    expect(yearsIn(list, 'hireDate')).toEqual(['2024', '2020'])
    expect(yearsIn(list, 'leaveDate')).toEqual(['2026', '2025'])
    expect(yearsIn([], 'leaveDate')).toEqual([])
  })
})

describe('목록 순서', () => {
  const more = [...list, employee({ id: 'e', empNo: 'A5', name: '마', rank: '대리', status: '휴직', hireDate: '2021-01-01', leaveDate: '' })]

  it('퇴사만 볼 때는 최근에 퇴사한 순서, 나머지는 원래 순서다', () => {
    const later = [...more, employee({ id: 'f', empNo: 'A6', status: '퇴사', leaveDate: '2026-11-30' })]
    expect(listEmployees(later, { status: '퇴사' }).map((e) => e.id)).toEqual(['f', 'c', 'd'])
    expect(listEmployees(later, { status: '' }).map((e) => e.id)).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
    expect(later.map((e) => e.id)).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
  })
})
