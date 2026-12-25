// QR 코드 그림: 화면에는 SVG(크게 해도 또렷함), 저장은 PNG
import { qrCells, qrPath, QUIET } from '../domain/qr.js'
import { h } from './dom.js'

const SVG = 'http://www.w3.org/2000/svg'
const PIXELS = 16
const svgEl = (tag, attrs) => {
  const el = document.createElementNS(SVG, tag)
  Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, value))
  return el
}

export const qrImage = (text, label) => {
  const cells = qrCells(text)
  const size = cells.length + QUIET * 2
  const svg = svgEl('svg', { viewBox: `0 0 ${size} ${size}`, role: 'img', 'aria-label': label, class: 'qr', 'shape-rendering': 'crispEdges' })
  svg.append(svgEl('rect', { width: size, height: size, fill: '#fff' }), svgEl('path', { d: qrPath(cells), fill: '#000' }))
  return svg
}

export const downloadQr = (text, filename) => {
  const cells = qrCells(text)
  const size = (cells.length + QUIET * 2) * PIXELS
  const canvas = h('canvas', { width: size, height: size })
  const pen = canvas.getContext('2d')
  pen.fillStyle = '#fff'
  pen.fillRect(0, 0, size, size)
  pen.fillStyle = '#000'
  cells.forEach((row, y) => row.forEach((dark, x) => dark && pen.fillRect((x + QUIET) * PIXELS, (y + QUIET) * PIXELS, PIXELS, PIXELS)))
  const link = h('a', { href: canvas.toDataURL('image/png'), download: filename })
  document.body.append(link)
  link.click()
  link.remove()
}
