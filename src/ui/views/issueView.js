// 증명서: 「발급」 탭과 「발급 대장」 탭(issueLedger.js)
import { companyProblem } from '../../domain/company.js'
import { findEmployee } from '../../domain/employees.js'
import {
  availableTypes, createIssuance, defaultItems, draftIssuance, ISSUE_ITEMS,
} from '../../domain/issuances.js'
import { departmentName } from '../../domain/organization.js'
import {
  button, createViewState, field, input, section, select, tabs,
} from '../components.js'
import { h } from '../dom.js'
import { runAction } from '../feedback.js'
import { extraFields, issueDoc, NO_EXTRAS, printIssue } from './issueDoc.js'
import { ledgerPanel } from './issueLedger.js'

const TABS = [['new', '발급'], ['ledger', '발급 대장']]
const PURPOSES = ['금융기관 제출용', '관공서 제출용', '이직 회사 제출용', '비자 신청용']
// type과 items가 비어 있으면 그 직원의 기본값. issuedId: 방금 발급한 증명서
const EMPTY = { type: '', items: null, purpose: '', submitTo: '', issuedId: '', ...NO_EXTRAS }
const view = createViewState(EMPTY)
// 직원을 바꾸거나 다른 화면으로 가면 적던 생년월일·주소를 지운다
window.addEventListener('hashchange', () => view.set(EMPTY))

const employeeSelect = ({ state, navigate }, id) => {
  const people = state.employees.toSorted((a, b) => a.name.localeCompare(b.name, 'ko'))
  const label = (e) => `${e.name} (${e.empNo}) · ${departmentName(state, e.deptId)}${e.status === '재직' ? '' : ` · ${e.status}`}`
  return field('직원', select('employeeId', [['', '선택'], ...people.map((e) => [e.id, label(e)])], id, { 'aria-label': '직원', onChange: (event) => navigate(`/issue?id=${event.target.value}`) }))
}

const inputOf = (emp, types) => {
  const { type, items, purpose, submitTo } = view.get()
  const chosen = types.includes(type) ? type : types[0]
  return { employeeId: emp.id, type: chosen, items: items ?? defaultItems(chosen), purpose, submitTo }
}

const itemChecks = (chosen, onChange) => h('fieldset', { class: 'issue-items' },
  h('legend', {}, '넣을 항목 (직원이 요청한 것만)'),
  ISSUE_ITEMS.map(([key, label]) => h('label', { class: 'check' },
    h('input', { type: 'checkbox', name: 'items', value: key, checked: chosen.includes(key), onChange: (event) => onChange(key, event.target.checked) }), label)))

const issueAndPrint = ({ store, today, rerender }, draftInput) => {
  const box = { created: null }
  const done = runAction(store, (s, ctx) => {
    const result = createIssuance(s, draftInput(), today, ctx)
    box.created = result.value
    return result
  }, (record) => `제${record.number}호로 발급했습니다.`)
  if (!done) return
  view.set({ issuedId: box.created.id })
  rerender()
  printIssue(box.created)
}

const issueForm = (context, emp, types) => {
  const { state, today, rerender } = context
  const draftInput = () => inputOf(emp, types)
  const preview = () => issueDoc(draftIssuance(state, draftInput(), today), view.get())
  const box = { doc: preview() }
  // 글자를 치는 동안 커서가 남도록 문서만 새로 그린다
  const change = (patch) => {
    view.set(patch)
    const next = preview()
    box.doc.replaceWith(next)
    box.doc = next
  }
  const toggle = (key, on) => change({ items: on ? [...draftInput().items, key] : draftInput().items.filter((k) => k !== key) })
  const problem = companyProblem(state)
  const { purpose, submitTo } = view.get()
  const controls = [
    field('종류', select('type', types, draftInput().type, { 'aria-label': '종류', onChange: (event) => { view.set({ type: event.target.value, items: null }); rerender() } })),
    field('용도', input('purpose', { value: purpose, maxlength: 50, list: 'issue-purposes', onInput: (event) => change({ purpose: event.target.value }) })),
    h('datalist', { id: 'issue-purposes' }, PURPOSES.map((value) => h('option', { value }))),
    field('제출처', input('submitTo', { value: submitTo, maxlength: 50, onInput: (event) => change({ submitTo: event.target.value }) })),
    itemChecks(draftInput().items, toggle),
    extraFields(view.get(), change),
    problem ? h('p', { class: 'warn-text' }, '회사명과 대표자가 없어 발급할 수 없습니다. ', h('a', { href: '#/settings?tab=org' }, '회사 정보 입력')) : null,
    h('div', { class: 'actions' }, button('발급하고 인쇄', () => issueAndPrint(context, draftInput), 'btn-primary', { disabled: Boolean(problem) })),
  ]
  return { controls, doc: box.doc }
}

const issuedView = ({ navigate, rerender }, record) => ({
  controls: [
    h('p', {}, h('strong', {}, `제${record.number}호로 발급했습니다.`)),
    h('p', { class: 'muted' }, '인쇄한 뒤 (직인) 자리에 도장을 찍어 주세요. 인쇄를 취소했으면 [다시 인쇄]를 누릅니다. 잘못 발급했으면 발급 대장에서 취소합니다.'),
    h('div', { class: 'actions wrap' },
      button('발급 대장', () => navigate('/issue?tab=ledger')),
      button('새로 발급', () => { view.set(EMPTY); rerender() }),
      button('다시 인쇄', () => printIssue(record), 'btn-primary')),
  ],
  doc: issueDoc(record, view.get()),
})

const contentOf = (context, emp) => {
  const issued = context.state.issuances.find((r) => r.id === view.get().issuedId)
  if (issued) return issuedView(context, issued)
  const guide = (text) => ({ controls: [], doc: section('', h('p', { class: 'muted' }, text)) })
  if (!emp) return guide('직원을 고르면 증명서 미리보기가 나옵니다.')
  const types = availableTypes(emp, context.today)
  return types.length ? issueForm(context, emp, types) : guide(`입사일(${emp.hireDate})이 아직 오지 않아 발급할 수 없습니다.`)
}

const issuePanel = (context) => {
  const emp = findEmployee(context.state, context.params.id)
  const { controls, doc } = contentOf(context, emp)
  return h('div', { class: 'issue-layout' },
    h('section', { class: 'panel issue-form no-print' }, h('h2', {}, '증명서 발급'), employeeSelect(context, emp?.id ?? ''), controls), doc)
}

export const renderIssue = (context) => {
  const tab = context.params.tab === 'ledger' ? 'ledger' : 'new'
  return h('div', { class: 'compact' },
    h('div', { class: 'page-head with-tabs no-print' }, h('h1', {}, '증명서'), tabs(TABS, tab, (key) => context.navigate(key === 'new' ? '/issue' : '/issue?tab=ledger'))),
    tab === 'ledger' ? ledgerPanel(context) : issuePanel(context))
}
