// 넓은 화면에서는 긴 표를 좌우 두 줄로, 좁은 화면에서는 한 줄로 보여 준다
import { table } from './components.js'
import { clear, h } from './dom.js'
import { splitRows } from './splitRows.js'

const wide = window.matchMedia('(min-width: 1100px)')

export const splitTable = (columns, rows, emptyMessage) => {
  const root = h('div', { class: 'split-table' })
  const draw = () => {
    const parts = wide.matches ? splitRows(rows) : [rows]
    root.classList.toggle('is-split', parts.length > 1)
    clear(root).append(...parts.map((part) => table(columns, part, emptyMessage)))
  }
  // 화면에는 이 표가 하나뿐이라, 새로 그릴 때마다 바꿔 끼워 예전 표에 연결이 남지 않게 한다
  wide.onchange = draw
  draw()
  return root
}
