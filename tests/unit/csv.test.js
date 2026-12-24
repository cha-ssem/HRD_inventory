import { describe, expect, it } from 'vitest'
import { parseCsv, toCsv } from '../../src/domain/csv.js'

describe('CSV', () => {
  it('BOM, 따옴표, 칸 안의 쉼표·줄바꿈, 빈 줄을 처리한다', () => {
    const text = '\uFEFF사번,이름\r\nA1,"김, 하늘"\r\n\r\nA2,"줄\n바꿈 ""인용"""\r\n'
    expect(parseCsv(text)).toEqual([['사번', '이름'], ['A1', '김, 하늘'], ['A2', '줄\n바꿈 "인용"']])
  })

  it('마지막 줄에 줄바꿈이 없어도 읽는다', () => {
    expect(parseCsv('a,b\nc,d')).toEqual([['a', 'b'], ['c', 'd']])
  })

  it('BOM을 붙이고, 수식처럼 보이는 값을 막는다', () => {
    expect(toCsv([['a', 'b,c'], ['=1+1', 3]])).toBe('\uFEFFa,"b,c"\r\n\'=1+1,3')
  })
})
