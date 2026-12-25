// 증명서 → 발급 대장: 찾기, 다시 인쇄, 취소
import { cancelIssuance, duplicateNumbers, ISSUE_TYPES, searchIssuances } from '../../domain/issuances.js'
import { logoOf } from '../../domain/logo.js'
import {
  badge, button, createViewState, input, section, select, table,
} from '../components.js'
import { h } from '../dom.js'
import { confirmDialog, runAction } from '../feedback.js'
import { extraFields, issueDoc, NO_EXTRAS, printIssue, sizeButton } from './issueDoc.js'

const view = createViewState({ query: '', type: '', year: '' })
// 다시 인쇄할 때 적은 생년월일·주소. 다른 화면으로 가면 지운다
const extras = createViewState(NO_EXTRAS)
window.addEventListener('hashchange', () => extras.set(NO_EXTRAS))

const cancel = async (store, record) => {
  const yes = await confirmDialog(`제${record.number}호 ${record.type}(${record.content.name})의 발급을 취소할까요? 기록은 남고, 번호는 다시 쓰지 않습니다.`, '발급 취소')
  if (yes) runAction(store, (s, ctx) => cancelIssuance(s, record.id, ctx), '발급을 취소했습니다.')
}

const reprintPanel = ({ state, navigate }, record) => {
  const box = { doc: issueDoc(record, extras.get(), logoOf(state)) }
  const change = (patch) => {
    extras.set(patch)
    const next = issueDoc(record, extras.get(), logoOf(state))
    box.doc.replaceWith(next)
    box.doc = next
  }
  return h('div', { class: 'issue-layout' },
    h('section', { class: 'panel no-print' },
      h('h2', {}, '다시 인쇄'),
      h('p', { class: 'muted' }, '발급할 때의 내용 그대로 인쇄합니다. 생년월일과 주소는 저장하지 않아 필요하면 새로 적습니다.'),
      extraFields(extras.get(), change),
      h('div', { class: 'actions' },
        sizeButton(),
        button('대장으로', () => navigate('/issue?tab=ledger')),
        button('인쇄 · PDF로 저장', () => printIssue(record), 'btn-primary'))),
    box.doc)
}

const columns = ({ store, navigate }, duplicates) => [
  { label: '번호', render: (r) => [`제${r.number}호`, duplicates.has(r.number) ? [' ', badge('번호 겹침', 'warn')] : null] },
  { label: '발급일', render: (r) => r.issuedOn },
  { label: '종류', render: (r) => r.type },
  { label: '이름', render: (r) => h('a', { href: `#/employee?id=${r.employeeId}` }, r.content.name) },
  { label: '용도', render: (r) => r.purpose },
  { label: '제출처', render: (r) => r.submitTo },
  {
    label: '',
    render: (r) => (r.cancelled ? badge('취소됨', 'muted') : h('div', { class: 'row-actions' },
      button('다시 인쇄', () => navigate(`/issue?tab=ledger&doc=${r.id}`), 'btn-small'),
      button('취소', () => cancel(store, r), 'btn-small'))),
  },
]

export const ledgerPanel = (context) => {
  const { state, params } = context
  const chosen = state.issuances.find((r) => r.id === params.doc && !r.cancelled)
  if (chosen) return reprintPanel(context, chosen)
  const duplicates = duplicateNumbers(state.issuances)
  const years = [...new Set(state.issuances.map((r) => r.issuedOn.slice(0, 4)))].sort().reverse()
  const count = h('span', { class: 'muted' })
  const list = h('div', { class: 'issue-ledger' })
  // 글자를 치는 동안 커서가 남도록 목록만 새로 그린다
  const draw = (patch = {}) => {
    view.set(patch)
    const found = searchIssuances(state.issuances, view.get())
    count.textContent = `${found.length}건`
    list.replaceChildren(table(columns(context, duplicates), found, state.issuances.length ? '조건에 맞는 증명서가 없습니다.' : '발급한 증명서가 없습니다.'))
  }
  draw()
  const { query, type, year } = view.get()
  return section('',
    h('div', { class: 'panel-tools' },
      h('div', { class: 'title-count' }, h('h2', {}, '발급 대장'), count),
      h('div', { class: 'filters' },
        input('query', { type: 'search', value: query, placeholder: '이름·번호·용도 검색', 'aria-label': '이름·번호·용도 검색', onInput: (event) => draw({ query: event.target.value }) }),
        select('type', [['', '전체 종류'], ...ISSUE_TYPES], type, { 'aria-label': '종류', onChange: (event) => draw({ type: event.target.value }) }),
        select('year', [['', '전체 연도'], ...years.map((y) => [y, `${y}년`])], year, { 'aria-label': '발급 연도', onChange: (event) => draw({ year: event.target.value }) }))),
    duplicates.size ? h('p', { class: 'warn-text' }, '두 PC에서 동시에 발급해 번호가 겹친 증명서가 있습니다. 하나를 취소하고 새로 발급해 주세요.') : null,
    list)
}
