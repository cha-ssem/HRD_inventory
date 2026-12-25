import jsQR from 'jsqr'
import { describe, expect, it } from 'vitest'
import { qrCells, qrPath, QUIET } from '../../src/domain/qr.js'

// 만든 도구와 다른 판독 도구로 읽어 본다
const read = (cells, scale = 4) => {
  const size = (cells.length + QUIET * 2) * scale
  const pixels = new Uint8ClampedArray(size * size * 4).map((_, i) => {
    if (i % 4 === 3) return 255
    const at = Math.floor(i / 4)
    const x = Math.floor((at % size) / scale) - QUIET
    const y = Math.floor(Math.floor(at / size) / scale) - QUIET
    return cells[y]?.[x] ? 0 : 255
  })
  return jsQR(pixels, size, size)?.data
}

describe('QR 코드', () => {
  it('실제 길이의 구글 폼 주소와 짧은 주소를 그대로 읽는다', () => {
    for (const url of [`https://docs.google.com/forms/d/e/1FAIpQLS${'aB3-_x'.repeat(8)}w/viewform`, 'https://forms.gle/AbCd1234']) expect(read(qrCells(url))).toBe(url)
  })
  it('검은 칸만 그리고, 둘레를 비운다', () => {
    const cells = qrCells('https://forms.gle/a')
    const path = qrPath(cells)
    expect(path.match(/M/g)).toHaveLength(cells.flat().filter(Boolean).length)
    expect(path.startsWith(`M${QUIET} ${QUIET}h1`)).toBe(true)
  })
})
