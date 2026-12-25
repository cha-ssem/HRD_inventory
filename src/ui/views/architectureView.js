// 설정 → 시스템 구성. [시스템 아키텍처 보기]를 누르면 큰 창에 문서를 연다
import * as doc from '../../data/architecture.js'
import { button, section } from '../components.js'
import { h } from '../dom.js'
import { MENU_GROUPS } from '../menu.js'
import { architectureMap } from './architectureMap.js'

const band = (className, ...children) => h('section', { class: `arch-band ${className}` }, h('div', { class: 'arch-in' }, children))

const codes = (names) => (names.length ? names.map((name, i) => [i ? ', ' : null, h('code', {}, name)]) : '—')

// 휴대폰에서는 제목 줄 대신 칸마다 이름(data-label)을 붙여 세로로 보여 준다
const stackTable = (head, rows) => h('table', { class: 'arch-table' },
  h('thead', {}, h('tr', {}, head.map((label) => h('th', { scope: 'col' }, label)))),
  h('tbody', {}, rows.map((cells) => h('tr', {}, cells.map((cell, i) => h('td', { dataset: { label: head[i] } }, h('div', {}, cell)))))))

const stepList = (title, steps) => h('div', {}, h('h3', {}, title),
  h('ol', { class: 'arch-steps' }, steps.map(({ title: name, text, hot }) => h('li', { class: hot ? 'hot' : '' }, h('div', {}, name, text ? h('p', {}, text) : null)))))

const principle = ({ title: [before, strong, after], text }) => h('div', {}, h('h4', {}, before, h('b', {}, strong), after), h('p', {}, text))

const big = (value, label) => h('div', {}, h('div', { class: 'arch-big' }, value), h('p', {}, label))

const structure = () => {
  const [hr, training] = MENU_GROUPS
  const { unit, screen, asOf } = doc.COUNTS
  return [h('h3', {}, '코드 구조'),
    h('div', { class: 'arch-tree' }, doc.CODE_TREE.map(([path, note]) => h('div', {}, h('code', {}, path), h('p', {}, note)))),
    h('div', { class: 'arch-three arch-counts' }, big(unit, '규칙 검사 (Vitest)'), big(screen, '화면 검사 (Playwright)'),
      big(hr.items.length + training.items.length, `메뉴 (${hr.name} ${hr.items.length} · ${training.name} ${training.items.length})`)),
    h('p', { class: 'arch-note' }, `검사 수는 ${asOf} 기준입니다.`)]
}

const content = () => [
  h('header', { class: 'arch-band arch-hero' }, h('div', { class: 'arch-in' }, h('h2', {}, doc.TITLE), h('p', {}, doc.INTRO))),
  band('alt', h('figure', {}, h('div', { class: 'arch-scroll', tabindex: '0', role: 'group', 'aria-label': '구성도' }, architectureMap()), h('figcaption', {}, doc.CAPTION))),
  band('', h('h3', {}, '설계의 세 가지 원칙'), h('div', { class: 'arch-three' }, doc.PRINCIPLES.map(principle))),
  band('alt', h('h3', {}, '데이터 지도: 무엇이 어디에 저장되나'),
    stackTable(['영역', '저장소 키', '동기화 경로', '구글 시트 탭'], doc.DATA_MAP.map(({ area, key, path, tabs }) => [area, h('code', {}, key), path, codes(tabs)])),
    h('p', { class: 'arch-note' }, doc.DATA_NOTE)),
  band('', h('div', { class: 'arch-two' }, stepList('입력 한 건이 다른 PC에 닿기까지', doc.RECORD_STEPS), stepList('코드가 화면에 닿기까지', doc.CODE_STEPS))),
  band('alt', structure()),
  band('', h('h3', {}, '운영할 때 알아 둘 점'), stackTable(['항목', '내용'], doc.OPERATIONS)),
]

export const openArchitecture = () => {
  const dialog = h('dialog', { class: 'dialog arch-dialog', 'aria-labelledby': 'arch-title' },
    h('div', { class: 'arch-head' }, h('h2', { id: 'arch-title' }, '시스템 아키텍처'),
      h('button', { type: 'button', class: 'arch-close', 'aria-label': '닫기', onClick: () => dialog.close() }, '✕')),
    h('div', { class: 'arch-body', tabindex: '0', role: 'region', 'aria-label': '아키텍처 문서' }, content()))
  // 창 바깥(어두운 곳)을 누르면 닫는다
  dialog.addEventListener('click', (event) => event.target === dialog && dialog.close())
  dialog.addEventListener('close', () => dialog.remove())
  document.body.append(dialog)
  dialog.showModal()
}

export const architecturePanel = () => section('시스템 구성',
  h('p', { class: 'muted' }, '화면, 브라우저 저장소, 구글 시트 동기화, Apps Script, 배포가 어떻게 이어지는지 정리한 문서입니다.'),
  button('시스템 아키텍처 보기', openArchitecture))
