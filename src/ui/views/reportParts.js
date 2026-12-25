// 대장과 보고서가 함께 쓰는 문서 조각 (Step 5)
import logoUrl from '../../assets/barcode-logo-black.png'
import { button } from '../components.js'
import { downloadText, h } from '../dom.js'

export const docHeader = (title, details) => h('header', { class: 'doc-head' },
  h('div', { class: 'doc-title' }, h('img', { src: logoUrl, alt: '', width: 36, height: 36 }), h('h2', {}, title)),
  h('table', { class: 'doc-approval', 'aria-label': '결재' },
    h('thead', {}, h('tr', {}, ['작성', '검토', '승인'].map((label) => h('th', {}, label)))),
    h('tbody', {}, h('tr', {}, ['', '', ''].map(() => h('td', {}))))),
  h('p', { class: 'doc-details' }, details.filter(Boolean).join(' · ')))

export const docTable = (label, headers, rows, empty = '해당 없음') => h('div', { class: 'table-wrap' }, h('table', { class: 'doc-table', 'aria-label': label },
  h('thead', {}, h('tr', {}, headers.map((text) => h('th', {}, text)))),
  h('tbody', {}, rows.length
    ? rows.map((row) => h('tr', {}, row.map((cell) => h('td', { class: typeof cell === 'number' ? 'num' : '' }, cell))))
    : h('tr', {}, h('td', { colspan: headers.length, class: 'empty' }, empty)))))

export const docStats = (items) => h('dl', { class: 'doc-stats' }, items.map(([key, label, value]) =>
  h('div', {}, h('dt', {}, label), h('dd', { dataset: { stat: key } }, value))))

export const docBlock = (title, ...children) => h('section', { class: 'doc-block' }, h('h3', {}, title), children)

export const rateText = (rate) => (rate === null ? '-' : `${rate}%`)

// 인쇄 창의 「PDF로 저장」 파일 이름이 문서 이름이 되도록 잠시 제목을 바꾼다
export const printDoc = (name) => {
  const title = document.title
  document.title = name
  window.addEventListener('afterprint', () => { document.title = title }, { once: true })
  window.print()
}

export const docActions = (name, csv) => h('div', { class: 'actions doc-actions' },
  button('CSV 내려받기', () => downloadText(`${name}.csv`, csv(), 'text/csv;charset=utf-8')),
  button('인쇄 · PDF로 저장', () => printDoc(name), 'btn-primary'))
