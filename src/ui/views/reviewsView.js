// 역량 평가 화면의 탭
import { createViewState, tabs } from '../components.js'
import { h } from '../dom.js'
import { reviewSetupPanel } from './reviewSetup.js'
import { scorePanel } from './scoreEntry.js'
import { trainingOverviewPanel } from './trainingOverviewView.js'

const view = createViewState({ cycleId: '', deptId: '', employeeId: '', status: '', sort: '', showAverage: false })

const TABS = [['score', '점수·결과'], ['needs', '교육 추천·전후 비교'], ['setup', '역량 항목·회차']]
// 예전 전후 비교 주소로 와도 합친 화면을 연다
const OLD_TABS = { compare: 'needs' }

// 회차를 아직 고르지 않았으면 가장 최근 회차를 보여 준다
const currentCycleId = (state) => view.get().cycleId || state.cycles.at(-1)?.id || ''

export const renderReviews = ({ store, state, params, rerender, navigate }) => {
  const wanted = OLD_TABS[params.tab] ?? params.tab
  const tab = TABS.some(([key]) => key === wanted) ? wanted : 'score'
  const panels = {
    score: () => scorePanel({ state, store, view, rerender }, currentCycleId(state)),
    needs: () => trainingOverviewPanel(state, rerender),
    setup: () => reviewSetupPanel(state, store, rerender),
  }
  return h('div', { class: 'compact' },
    h('div', { class: 'page-head with-tabs' }, h('h1', {}, '역량 평가'), tabs(TABS, tab, (key) => navigate(`/reviews?tab=${key}`)),
      h('p', { class: 'muted tabs-side' }, '점수와 의견은 인사 담당자만 보는 정보입니다.')),
    panels[tab]())
}
