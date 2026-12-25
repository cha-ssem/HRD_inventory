// 접어 두고 제목 옆 버튼으로 펼치는 칸. details라서 다시 그려져도 펼친 상태와 입력이 남고, 저장하면 접힌다 (drafts.js)
import { button } from './components.js'
import { h } from './dom.js'

// title: 펼친 칸을 기억하는 이름이라 한 화면에서 서로 달라야 한다
export const foldPanel = ({ id, label, title = label }, ...children) => {
  const panel = h('details', { class: 'panel fold-panel', id }, h('summary', {}, title), ...children)
  const toggle = button(label, () => { panel.open = !panel.open }, '', { 'aria-expanded': 'false', 'aria-controls': id })
  panel.addEventListener('toggle', () => toggle.setAttribute('aria-expanded', String(panel.open)))
  return { panel, toggle }
}
