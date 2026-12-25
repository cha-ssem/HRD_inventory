import { departmentName } from '../../domain/organization.js'
import { cycleSummary } from '../../domain/reviews.js'
import {
  createViewState, field, pageHeader, section, select, table, tabs,
} from '../components.js'
import { formatNumber, h } from '../dom.js'
import { reviewSetupPanel } from './reviewSetup.js'
import { scorePanel } from './scoreEntry.js'
import { trainingNeedsPanel } from './trainingNeedsView.js'

const view = createViewState({ cycleId: '', deptId: '', employeeId: '' })

const TABS = [['score', '점수 입력'], ['results', '회차 결과'], ['needs', '교육 추천'], ['setup', '역량 항목·회차']]

// 회차를 아직 고르지 않았으면 가장 최근 회차를 보여 준다
const currentCycleId = (state) => view.get().cycleId || state.cycles.at(-1)?.id || ''

const cyclePicker = (state, rerender) => h('div', { class: 'filters' },
  field('평가 회차', select('cycleId', [['', '선택'], ...state.cycles.map((c) => [c.id, `${c.name} (${c.status})`])], currentCycleId(state), {
    onChange: (event) => { view.set({ cycleId: event.target.value }); rerender() },
  })))

const resultsPanel = (state, rerender) => {
  const cycle = state.cycles.find((c) => c.id === currentCycleId(state))
  const rows = cycle ? cycleSummary(state, cycle.id).filter((r) => r.employee) : []
  return section('회차 결과', cyclePicker(state, rerender),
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
    score: () => scorePanel({ state, store, view, rerender }, currentCycleId(state)),
    results: () => resultsPanel(state, rerender),
    needs: () => trainingNeedsPanel(state),
    setup: () => reviewSetupPanel(state, store, rerender),
  }
  return h('div', {},
    pageHeader('역량 평가', '평가 점수와 의견은 인사 담당자만 보는 정보입니다. 확정한 회차는 고칠 수 없습니다.'),
    tabs(TABS, tab, (key) => navigate(`/reviews?tab=${key}`)),
    panels[tab]())
}
