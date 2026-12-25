// 역량 평가 → 점수·결과: 왼쪽에서 직원을 고르고 오른쪽에서 점수를 넣는다
import { isEmployed } from '../../domain/employees.js'
import { departmentName } from '../../domain/organization.js'
import { nextToScore, scoreList, scoreProgress } from '../../domain/reviewProgress.js'
import { competenciesFor, saveScores } from '../../domain/reviews.js'
import { inlineField, input, select } from '../components.js'
import { h } from '../dom.js'
import { hasUnsaved } from '../drafts.js'
import { confirmDialog, runAction, toast } from '../feedback.js'
import { revisionForm } from './reviewRevision.js'
import { scoreListFilters, scoreListTable } from './scoreList.js'

const FORM_LABEL = '역량 점수 입력'

const scoreRow = (comp, prev, locked) => h('tr', { dataset: { comp: comp.id } },
  h('td', {}, h('strong', {}, comp.name), locked ? null : h('div', { class: 'muted' }, comp.description)),
  h('td', {}, select(`score-${comp.id}`, [['', '-'], ...Array.from({ length: comp.scaleMax }, (_, i) => String(i + 1))], prev?.score ?? '', { disabled: locked, 'aria-label': `${comp.name} 점수` })),
  h('td', {}, input(`comment-${comp.id}`, { value: prev?.comment ?? '', maxlength: 200, disabled: locked, placeholder: locked ? null : '의견', 'aria-label': `${comp.name} 의견` })))

const saveButtons = () => h('div', { class: 'actions' },
  h('button', { type: 'submit', class: 'btn' }, '저장'),
  h('button', { type: 'submit', class: 'btn btn-primary', value: 'next' }, '저장하고 다음 직원'))

const goNext = ({ store, view, rerender }, cycle, emp) => {
  const next = nextToScore(store.getState(), cycle.id, emp.id, { deptId: view.get().deptId })
  if (!next) return toast('점수를 더 넣을 다른 직원이 없습니다.')
  view.set({ employeeId: next.id })
  rerender()
  document.querySelector('.score-list [aria-pressed=true]')?.scrollIntoView({ block: 'nearest' })
  document.querySelector(`form[aria-label="${FORM_LABEL}"] select`)?.focus()
  return undefined
}

const scoreForm = (context, cycle, emp) => {
  const { state, store } = context
  const comps = competenciesFor(state, emp)
  if (!comps.length) return h('p', { class: 'muted' }, '이 직원의 직무에 맞는 역량 항목이 없습니다.')
  const retired = !isEmployed(emp)
  const locked = retired || cycle.status === '확정'
  const existing = (compId) => state.reviews.find((r) => r.cycleId === cycle.id && r.employeeId === emp.id && r.competencyId === compId)
  const form = h('form', { class: `form${locked ? ' locked' : ''}`, 'aria-label': FORM_LABEL, 'data-draft': `${cycle.id}:${emp.id}` },
    h('div', { class: 'table-wrap' }, h('table', { class: 'score-table' },
      h('thead', {}, h('tr', {}, ['역량', '점수', '의견'].map((label) => h('th', {}, label)))),
      h('tbody', {}, comps.map((c) => scoreRow(c, existing(c.id), locked))))),
    locked ? h('p', { class: 'muted' }, retired ? '퇴사한 직원이라 볼 수만 있습니다.' : '확정된 회차라 점수를 바로 고칠 수 없습니다. 고쳐야 하면 수정본을 남겨 주세요.') : saveButtons())
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const entries = comps.map((c) => ({
      cycleId: cycle.id, employeeId: emp.id, competencyId: c.id,
      score: form.elements[`score-${c.id}`].value, comment: form.elements[`comment-${c.id}`].value,
    }))
    const saved = runAction(store, (s, ctx) => saveScores(s, entries, ctx), (count) => `${emp.name} 님의 ${count}개 점수를 저장했습니다.`)
    if (saved && event.submitter?.value === 'next') goNext(context, cycle, emp)
  })
  return locked && !retired ? [form, revisionForm(state, store, cycle, emp)] : form
}

// 저장하지 않은 점수가 있으면 먼저 묻는다
const mayLeave = async () => !hasUnsaved(document.querySelector('main'))
  || confirmDialog('저장하지 않은 내용이 있습니다. 저장하지 않고 이동할까요?', '저장하지 않고 이동')

// 그만두면 고르던 칸을 되돌린다
const changePick = ({ view, rerender }, current) => async (event) => {
  const { name, value } = event.target
  if (!(await mayLeave())) {
    event.target.value = current[name]
    return
  }
  view.set({ [name]: value })
  rerender()
}

// 휴대폰에서는 점수 칸이 목록 아래에 있으므로 그리로 내려간다
const pickEmployee = ({ view, rerender }) => async (id) => {
  if (id === view.get().employeeId || !(await mayLeave())) return
  view.set({ employeeId: id })
  rerender()
  document.querySelector(`.score-list [data-employee="${id}"]`)?.focus({ preventScroll: true })
  if (window.matchMedia('(max-width: 860px)').matches) document.querySelector('.score-entry')?.scrollIntoView()
}

const pickers = (context, cycleId, onPick) => {
  const { state, view } = context
  const { deptId } = view.get()
  const onChange = changePick(context, { cycleId, deptId })
  return h('div', { class: 'filters' },
    inlineField('평가 회차', select('cycleId', [['', '선택'], ...state.cycles.map((c) => [c.id, `${c.name} (${c.status})`])], cycleId, { onChange })),
    inlineField('부서', select('deptId', [['', '전체'], ...state.departments.map((d) => [d.id, d.name])], deptId, { onChange })),
    cycleId ? scoreListFilters(context, cycleId, onPick) : null)
}

const entryPanel = (context, cycle, emp) => h('div', { class: 'score-entry' },
  emp ? [
    h('h3', {}, emp.name, h('span', { class: 'muted' }, ` · ${departmentName(context.state, emp.deptId)} · ${emp.job} `), h('a', { href: `#/employee?id=${emp.id}` }, '직원 상세')),
    scoreForm(context, cycle, emp),
  ] : h('p', { class: 'muted' }, '목록에서 직원을 누르면 그 직원의 직무에 맞는 역량이 나옵니다.'))

// context: { state, store, view, rerender }
export const scorePanel = (context, cycleId) => {
  const { state, view } = context
  const { deptId, employeeId } = view.get()
  const cycle = state.cycles.find((c) => c.id === cycleId)
  const progress = scoreProgress(state, cycleId, { deptId })
  // 다른 부서로 거르면 앞서 고른 직원은 풀린다. 상태로 거를 때는 적던 점수가 있을 수 있어 그대로 둔다
  const emp = scoreList(state, cycleId, { deptId }).find((r) => r.employee.id === employeeId)?.employee
  const onPick = pickEmployee(context)
  return h('section', { class: 'panel' }, h('div', { class: 'panel-tools' }, h('h2', {}, '점수·결과'), pickers(context, cycle ? cycleId : '', onPick)),
    cycle ? [
      h('p', { class: 'progress-text' }, h('strong', {}, `${progress.total}명 중 ${progress.done}명 완료`), ' · 직무에 맞는 역량에 모두 점수가 있으면 완료입니다.'),
      h('div', { class: 'score-layout' }, scoreListTable(context, cycleId, onPick), entryPanel(context, cycle, emp)),
    ] : h('p', { class: 'muted' }, '평가 회차를 골라 주세요. 회차는 「역량 항목·회차」에서 만듭니다.'))
}
