// 직원 목록 정렬 (src/domain/employeeSort.js)
import { describe, expect, it } from 'vitest'
import { nextSort, sortEmployees } from '../../src/domain/employeeSort.js'
import { baseState, employee } from './helpers.js'

const state = { ...baseState(), ranks: ['사원', '대리', '과장'] }
const list = [
  employee({ id: 'a', empNo: 'HR-10', name: '다', deptId: 'd2', rank: '과장', job: '포장', employmentType: '인턴', hireDate: '2024-03-02', leaveDate: '', status: '휴직' }),
  employee({ id: 'b', empNo: 'HR-2', name: '가', deptId: 'd1', rank: '대리', job: '', employmentType: '정규직', hireDate: '2020-01-01', leaveDate: '2026-05-01', status: '퇴사' }),
  employee({ id: 'c', empNo: 'HR-1', name: '나', deptId: 'd1', rank: '사원', job: '검사', employmentType: '계약직', hireDate: '2024-03-02', leaveDate: '2025-05-01', status: '퇴사' }),
  employee({ id: 'd', empNo: 'HR-3', name: '라', deptId: 'd2', rank: '없어진 직급', job: '검사', employmentType: '정규직', hireDate: '2022-01-01', leaveDate: '', status: '재직' }),
]
const ids = (sortKey, sortDir = 'asc') => sortEmployees(state, list, { sortKey, sortDir }).map((e) => e.id).join('')

describe('직원 목록 정렬', () => {
  it.each([
    ['empNo', 'cbda', 'adbc'],
    ['name', 'bcad', 'dacb'],
    ['employmentType', 'bdca', 'acbd'],
    ['hireDate', 'bdca', 'cadb'],
    ['status', 'dacb', 'cbad'],
  ])('%s: 오름차순과 내림차순. 값이 같으면 늘 사번 순서', (key, asc, desc) => {
    expect([ids(key), ids(key, 'desc')]).toEqual([asc, desc])
  })
  it('부서와 직급은 가나다순이 아니라 설정에 적은 순서다', () => {
    expect(ids('deptId')).toBe('cbda')
    expect(ids('rank')).toBe('cbad')
    expect(ids('rank', 'desc')).toBe('abcd')
  })
  it('빈 직무와 퇴사일은 어느 방향이든 맨 아래다', () => {
    expect([ids('job'), ids('job', 'desc')]).toEqual(['cdab', 'acdb'])
    expect([ids('leaveDate'), ids('leaveDate', 'desc')]).toEqual(['cbda', 'bcda'])
  })
  it('정렬을 고르지 않았거나 모르는 항목이면 받은 순서 그대로이고, 원본은 바꾸지 않는다', () => {
    expect([ids(''), ids('salary')]).toEqual(['abcd', 'abcd'])
    ids('name')
    expect(list.map((e) => e.id).join('')).toBe('abcd')
  })
})

describe('제목을 누를 때마다', () => {
  it('오름차순, 내림차순, 처음 순서로 돌고, 다른 항목은 오름차순부터 시작한다', () => {
    const first = nextSort({ sortKey: '', sortDir: '' }, 'name')
    const second = nextSort(first, 'name')
    expect([first, second, nextSort(second, 'name')]).toEqual([{ sortKey: 'name', sortDir: 'asc' }, { sortKey: 'name', sortDir: 'desc' }, { sortKey: '', sortDir: '' }])
    expect(nextSort(second, 'rank')).toEqual({ sortKey: 'rank', sortDir: 'asc' })
  })
})
