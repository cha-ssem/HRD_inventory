import { describe, expect, it } from 'vitest'
import { groupByDept, shortNames } from '../../src/domain/peopleGroups.js'

const person = (id, name, deptId = 'd1') => ({ id, name, empNo: `A${id}`, deptId })

describe('직원 이름을 짧게 쓰기', () => {
  it('이름만 쓰고, 같은 이름이 있는 사람들만 사번을 붙인다', () => {
    const names = shortNames([person('1', '김하나'), person('2', '이두리'), person('3', '김하나')])
    expect([...names]).toEqual([['1', '김하나 (A1)'], ['2', '이두리'], ['3', '김하나 (A3)']])
  })
})

describe('부서별로 묶기', () => {
  const departments = [{ id: 'd1', name: '생산' }, { id: 'd2', name: '품질' }]
  it('부서 목록 순서로 묶고, 사람이 없는 부서는 뺀다', () => {
    const people = [person('1', '가', 'd2'), person('2', '나', 'd2')]
    expect(groupByDept(people, departments)).toEqual([{ name: '품질', people }])
    expect(groupByDept([person('3', '다', 'd2'), person('4', '라', 'd1')], departments).map((g) => g.name)).toEqual(['생산', '품질'])
  })
  it('부서를 찾을 수 없는 사람도 빠뜨리지 않는다', () => {
    expect(groupByDept([person('1', '가', 'gone')], departments)).toEqual([{ name: '(없음)', people: [person('1', '가', 'gone')] }])
  })
})
