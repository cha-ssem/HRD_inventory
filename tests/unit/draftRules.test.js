import { describe, expect, it } from 'vitest'
import { overwrittenElsewhere, pickDrafts } from '../../src/ui/draftRules.js'

const control = (over) => ({ form: '근태 입력', key: 'note', name: 'note', value: '', base: '', keep: [], ...over })

describe('입력 중인 내용 지키기', () => {
  it('처음 값에서 바뀐 칸만 기억한다', () => {
    const typed = control({ value: '적는 중' })
    expect(pickDrafts([typed, control({ key: 'date', name: 'date', value: '2026-01-01', base: '2026-01-01' })], '')).toEqual([typed])
  })
  it('방금 저장한 양식은 비우되, 이어 쓸 칸은 남긴다', () => {
    const date = control({ key: 'date', name: 'date', value: '2026-01-02', base: '2026-01-05', keep: ['date'] })
    const note = control({ value: '메모', keep: ['date'] })
    expect(pickDrafts([date, note], '근태 입력')).toEqual([date])
  })
  it('저장하지 않은 다른 양식의 입력은 그대로 둔다', () => {
    const other = control({ form: '회차 만들기', value: '적는 중' })
    expect(pickDrafts([other, control({ value: '메모' })], '근태 입력')).toEqual([other])
  })
  it('화면이 처음 값을 모르는 칸은 건드리지 않는다', () => {
    expect(pickDrafts([control({ value: 'x', base: undefined })], '')).toEqual([])
  })
  it('고치던 칸의 저장된 값이 다른 곳에서 바뀌었는지 안다', () => {
    const draft = control({ value: '내 값', base: '옛 값' })
    expect(overwrittenElsewhere(draft, '남의 값')).toBe(true)
    expect(overwrittenElsewhere(draft, '옛 값')).toBe(false)
    expect(overwrittenElsewhere(draft, '내 값')).toBe(false)
  })
})
