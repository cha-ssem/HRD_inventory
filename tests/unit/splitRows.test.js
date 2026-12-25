import { describe, expect, it } from 'vitest'
import { splitRows } from '../../src/ui/splitRows.js'

const rows = (n) => Array.from({ length: n }, (_, i) => i + 1)

describe('긴 표를 좌우 두 줄로 나누기', () => {
  it('왼쪽을 다 읽고 오른쪽으로 이어지며, 홀수면 왼쪽이 하나 더 많다', () => {
    const [left, right] = splitRows(rows(29))
    expect(left).toEqual(rows(15))
    expect(right).toEqual(rows(29).slice(15))
  })
  it('12줄까지는 나누지 않는다', () => {
    expect(splitRows(rows(12))).toEqual([rows(12)])
    expect(splitRows([])).toEqual([[]])
    expect(splitRows(rows(13))).toHaveLength(2)
  })
})
