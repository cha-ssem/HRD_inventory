// 역량 평가 → 점수 입력: 부서·직원 고르기, 진행 표시, 저장하고 다음 직원으로 넘어가기
import { nextToScore, scoreProgress } from '../../domain/reviewProgress.js'
import { competenciesFor, saveScores } from '../../domain/reviews.js'
import { inlineField, input, select } from '../components.js'
import { h } from '../dom.js'
import { hasUnsaved } from '../drafts.js'
import { confirmDialog, runAction, toast } from '../feedback.js'
import { revisionForm } from './reviewRevision.js'

const FORM_LABEL = '역량 점수 입력'

const scoreRow = (comp, prev, locked) => h('tr', { dataset: { comp: comp.id } },
  h('td', {}, h('strong', {}, comp.name), h('div', { class: 'muted' }, comp.description)),
  h('td', {}, select(`score-${comp.id}`, [['', '-'], ...Array.from({ length: comp.scaleMax }, (_, i) => String(i + 1))], prev?.score ?? '', { disabled: locked, 'aria-label': `${comp.name} 점수` })),
  h('td', {}, input(`comment-${comp.id}`, { value: prev?.comment ?? '', maxlength: 200, disabled: locked, placeholder: '의견', 'aria-label': `${comp.name} 의견` })))

const saveButtons = () => h('div', { class: 'actions' },
  h('button', { type: 'submit', class: 'btn' }, '저장'),
  h('button', { type: 'submit', class: 'btn btn-primary', value: 'next' }, '저장하고 다음 직원'))

const goNext = ({ store, view, rerender }, cycle, emp) => {
  const next = nextToScore(store.getState(), cycle.id, emp.id, { deptId: view.get().deptId })
  if (!next) return toast('점수를 더 넣을 다른 직원이 없습니다.')
  view.set({ employeeId: next.id })
  rerender()
  document.querySelector(`form[aria-label="${FORM_LABEL}"] select`)?.focus()
  return undefined
}

const scoreForm = (context, cycle, emp) => {
  const { state, store } = context
  const comps = competenciesFor(state, emp)
  if (!comps.length) return h('p', { class: 'muted' }, '이 직원의 직무에 맞는 역량 항목이 없습니다.')
  const locked = cycle.status === '확정'
  const existing = (compId) => state.reviews.find((r) => r.cycleId === cycle.id && r.employeeId === emp.id && r.competencyId === compId)
  const form = h('form', { class: 'form', 'aria-label': FORM_LABEL, 'data-draft': `${cycle.id}:${emp.id}` },
    h('div', { class: 'table-wrap' }, h('table', { class: 'score-table' },
      h('thead', {}, h('tr', {}, ['역량', '점수', '의견'].map((label) => h('th', {}, label)))),
      h('tbody', {}, comps.map((c) => scoreRow(c, existing(c.id), locked))))),
    locked ? h('p', { class: 'muted' }, '확정된 회차라 점수를 바로 고칠 수 없습니다. 고쳐야 하면 수정본을 남겨 주세요.') : saveButtons())
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const entries = comps.map((c) => ({
      cycleId: cycle.id, employeeId: emp.id, competencyId: c.id,
      score: form.elements[`score-${c.id}`].value, comment: form.elements[`comment-${c.id}`].value,
    }))
    const saved = runAction(store, (s, ctx) => saveScores(s, entries, ctx), (count) => `${emp.name} 님의 ${count}개 점수를 저장했습니다.`)
    if (saved && event.submitter?.value === 'next') goNext(context, cycle, emp)
  })
  return locked ? h('div', { class: 'two-col locked-score' }, form, revisionForm(state, store, cycle, emp)) : form
}

// 저장하지 않은 점수가 있으면 먼저 묻고, 그만두면 고르던 칸을 되돌린다
const changePick = ({ view, rerender }, current) => async (event) => {
  const { name, value } = event.target
  const leaves = hasUnsaved(document.querySelector('main'))
  if (leaves && !(await confirmDialog('저장하지 않은 내용이 있습니다. 저장하지 않고 이동할까요?', '저장하지 않고 이동'))) {
    event.target.value = current[name]
    return
  }
  view.set({ [name]: value })
  rerender()
}

const pickers = (context, cycleId, progress, employeeId) => {
  const { state, view } = context
  const { deptId } = view.get()
  const onChange = changePick(context, { cycleId, deptId, employeeId })
  const people = progress.rows.map(({ employee: e, status }) => [e.id, `${e.name} (${e.empNo})${cycleId ? ` · ${status}` : ''}`])
  return h('div', { class: 'filters' },
    inlineField('평가 회차', select('cycleId', [['', '선택'], ...state.cycles.map((c) => [c.id, `${c.name} (${c.status})`])], cycleId, { onChange })),
    inlineField('부서', select('deptId', [['', '전체'], ...state.departments.map((d) => [d.id, d.name])], deptId, { onChange })),
    inlineField('직원', select('employeeId', [['', '선택'], ...people], employeeId, { onChange })))
}

// context: { state, store, view, rerender }
export const scorePanel = (context, cycleId) => {
  const { state, view } = context
  const { deptId, employeeId } = view.get()
  const cycle = state.cycles.find((c) => c.id === cycleId)
  const progress = scoreProgress(state, cycleId, { deptId })
  // 다른 부서로 거르면 앞서 고른 직원은 풀린다
  const emp = progress.rows.find((r) => r.employee.id === employeeId)?.employee
  return h('section', { class: 'panel' }, h('div', { class: 'panel-tools' }, h('h2', {}, '점수 입력'), pickers(context, cycleId, progress, emp?.id ?? '')),
    cycle ? h('p', { class: 'progress-text' }, h('strong', {}, `${progress.total}명 중 ${progress.done}명 완료`), ' · 직무에 맞는 역량에 모두 점수가 있으면 완료입니다.') : null,
    cycle && emp ? scoreForm(context, cycle, emp) : h('p', { class: 'muted' }, '평가 회차와 직원을 고르면 그 직원의 직무에 맞는 역량이 나옵니다.'))
}
