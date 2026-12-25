import { isEmployed } from '../../domain/employees.js'
import { departmentName } from '../../domain/organization.js'
import { competenciesFor, cycleSummary, saveScores } from '../../domain/reviews.js'
import {
  createViewState, field, input, pageHeader, section, select, table, tabs,
} from '../components.js'
import { formatNumber, h } from '../dom.js'
import { runAction } from '../feedback.js'
import { revisionForm } from './reviewRevision.js'
import { reviewSetupPanel } from './reviewSetup.js'
import { trainingNeedsPanel } from './trainingNeedsView.js'

const view = createViewState({ cycleId: '', employeeId: '' })

const TABS = [['score', '점수 입력'], ['results', '회차 결과'], ['needs', '교육 추천'], ['setup', '역량 항목·회차']]

// 회차를 아직 고르지 않았으면 가장 최근 회차를 보여 준다
const currentCycleId = (state) => view.get().cycleId || state.cycles.at(-1)?.id || ''

const pickers = (state, rerender, { withEmployee }) => {
  const { employeeId } = view.get()
  const cycleId = currentCycleId(state)
  const onChange = (event) => { view.set({ [event.target.name]: event.target.value }); rerender() }
  return h('div', { class: 'filters' },
    field('평가 회차', select('cycleId', [['', '선택'], ...state.cycles.map((c) => [c.id, `${c.name} (${c.status})`])], cycleId, { onChange })),
    withEmployee ? field('직원', select('employeeId', [['', '선택'], ...state.employees.filter(isEmployed).map((e) => [e.id, `${e.name} (${e.empNo})`])], employeeId, { onChange })) : null)
}

const scoreForm = (state, store, cycle, emp) => {
  const comps = competenciesFor(state, emp)
  const locked = cycle.status === '확정'
  const existing = (compId) => state.reviews.find((r) => r.cycleId === cycle.id && r.employeeId === emp.id && r.competencyId === compId)
  const rows = comps.map((c) => {
    const prev = existing(c.id)
    return h('tr', { dataset: { comp: c.id } },
      h('td', {}, h('strong', {}, c.name), h('div', { class: 'muted' }, c.description)),
      h('td', {}, select(`score-${c.id}`, [['', '-'], ...Array.from({ length: c.scaleMax }, (_, i) => String(i + 1))], prev?.score ?? '', { disabled: locked, 'aria-label': `${c.name} 점수` })),
      h('td', {}, input(`comment-${c.id}`, { value: prev?.comment ?? '', maxlength: 200, disabled: locked, 'aria-label': `${c.name} 의견` })))
  })
  const form = h('form', { class: 'form', 'aria-label': '역량 점수 입력', 'data-draft': `${cycle.id}:${emp.id}` },
    h('div', { class: 'table-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, '역량'), h('th', {}, '점수'), h('th', {}, '의견'))), h('tbody', {}, rows))),
    locked ? h('p', { class: 'muted' }, '확정된 회차라 점수를 바로 고칠 수 없습니다. 고쳐야 하면 아래에서 수정본을 남겨 주세요.') : h('div', { class: 'actions' }, h('button', { type: 'submit', class: 'btn btn-primary' }, '저장')))
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const entries = comps.map((c) => ({
      cycleId: cycle.id, employeeId: emp.id, competencyId: c.id,
      score: form.elements[`score-${c.id}`].value, comment: form.elements[`comment-${c.id}`].value,
    }))
    runAction(store, (s, ctx) => saveScores(s, entries, ctx), (count) => `${count}개 점수를 저장했습니다.`)
  })
  if (!comps.length) return h('p', { class: 'muted' }, '이 직원의 직무에 맞는 역량 항목이 없습니다.')
  return locked ? h('div', {}, form, revisionForm(state, store, cycle, emp)) : form
}

const scorePanel = (state, store, rerender) => {
  const cycle = state.cycles.find((c) => c.id === currentCycleId(state))
  const emp = state.employees.find((e) => e.id === view.get().employeeId)
  return section('점수 입력', pickers(state, rerender, { withEmployee: true }),
    cycle && emp ? scoreForm(state, store, cycle, emp) : h('p', { class: 'muted' }, '평가 회차와 직원을 고르면 그 직원의 직무에 맞는 역량이 나옵니다.'))
}

const resultsPanel = (state, rerender) => {
  const cycle = state.cycles.find((c) => c.id === currentCycleId(state))
  const rows = cycle ? cycleSummary(state, cycle.id).filter((r) => r.employee) : []
  return section('회차 결과', pickers(state, rerender, { withEmployee: false }),
    cycle ? table([
      { label: '이름', render: (r) => h('a', { href: `#/employee?id=${r.employee.id}` }, r.employee.name) },
      { label: '부서', render: (r) => departmentName(state, r.employee.deptId) },
      { label: '평가 항목 수', class: 'num', render: (r) => r.count },
      { label: '평균', class: 'num', render: (r) => formatNumber(r.average) },
    ], rows.toSorted((a, b) => b.average - a.average), '이 회차에 입력된 점수가 없습니다.') : h('p', { class: 'muted' }, '평가 회차를 골라 주세요.'))
}

export const renderReviews = ({ store, state, params, rerender, navigate }) => {
  const tab = TABS.some(([key]) => key === params.tab) ? params.tab : 'score'
  const panels = {
    score: () => scorePanel(state, store, rerender),
    results: () => resultsPanel(state, rerender),
    needs: () => trainingNeedsPanel(state),
    setup: () => reviewSetupPanel(state, store, rerender),
  }
  return h('div', {},
    pageHeader('역량 평가', '평가 점수와 의견은 인사 담당자만 보는 정보입니다. 확정한 회차는 고칠 수 없습니다.'),
    tabs(TABS, tab, (key) => navigate(`/reviews?tab=${key}`)),
    panels[tab]())
}
