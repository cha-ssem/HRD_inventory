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

describe('2-0 리뷰 L2 수식 방지 대상 문자', () => {
  it('탭·줄바꿈(CR)으로 시작하는 값도 작은따옴표를 붙인다', () => {
    const rows = toCsv([['\t=1+1', '\r=1+1', '보통 글자']]).replace(/^\uFEFF/, '')
    expect(rows).toBe(`'\t=1+1,"'\r=1+1",보통 글자`)
  })
})
