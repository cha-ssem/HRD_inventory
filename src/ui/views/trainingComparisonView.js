// 역량 평가 「전후 비교」 탭 (Step 6-3). 직원 이름은 보여 주지 않는다. 대시보드·부서 현황·보고서에는 넣지 않는다.
import { MIN_GROUP, pickCycles, trainingComparison } from '../../domain/trainingComparison.js'
import {
  createViewState, inlineField, section, select, table,
} from '../components.js'
import { formatNumber, h } from '../dom.js'

const view = createViewState({ beforeId: '', afterId: '' })

const signed = (value) => (value > 0 ? `+${formatNumber(value)}` : formatNumber(value).replace('-', '−'))

const groupCell = (group, comparable) => (comparable
  ? h('span', {}, h('span', { class: 'muted group-count' }, `${group.count}명 `), `${group.before.toFixed(1)} → ${group.after.toFixed(1)} `, h('strong', {}, `(${signed(group.change)})`))
  : h('span', { class: 'muted' }, `${group.count}명`))

const gapCell = (row) => {
  if (row.comparable) return h('strong', {}, signed(row.gap))
  return h('span', { class: 'muted' }, row.courses.length ? `비교할 수 없음 (각각 ${MIN_GROUP}명 이상 필요)` : '비교할 수 없음')
}

const cyclePickers = ({ befores, afters, before, after }, rerender) => {
  const options = (cycles) => cycles.map((c) => [c.id, c.name])
  const onChange = (event) => { view.set({ [event.target.name]: event.target.value }); rerender() }
  return h('div', { class: 'filters' },
    inlineField('전 회차', select('beforeId', options(befores), before.id, { onChange })),
    inlineField('후 회차', select('afterId', options(afters), after.id, { onChange })))
}

const notes = ({ before, after }) => h('ul', { class: 'compare-notes muted' },
  h('li', {}, `들은 직원: ${before.name} 평가가 끝난 뒤부터 ${after.name} 평가가 시작하기 전까지 연결된 과정을 이수한 직원입니다. 두 회차에 모두 점수가 있는 직원만 셉니다.`),
  h('li', {}, '평가 기간 중에 이수한 직원은 점수를 매기기 전에 들었는지 알 수 없어 양쪽에서 모두 뺍니다.'),
  h('li', {}, '변화 차이는 들은 직원의 변화에서 듣지 않은 직원의 변화를 뺀 값입니다. 크다고 교육 덕분이라고 단정할 수는 없습니다. 점수가 낮던 직원은 교육과 상관없이 오르기도 합니다.'),
  h('li', {}, '평가 척도를 중간에 바꾼 역량은 비교가 맞지 않을 수 있습니다.'))

export const trainingComparisonPanel = (state, rerender) => {
  const cycles = pickCycles(state, view.get().beforeId, view.get().afterId)
  if (!cycles) {
    return section('교육 전후 점수 비교', h('p', { class: 'muted' }, '기간이 겹치지 않는 확정한 평가 회차가 두 개 있어야 비교할 수 있습니다. [역량 항목·회차]에서 회차를 확정하면 나옵니다.'))
  }
  const rows = trainingComparison(state, cycles.before.id, cycles.after.id)
  return h('section', { class: 'panel compare-panel' },
    h('div', { class: 'panel-tools' }, h('h2', {}, '교육 전후 점수 비교'), cyclePickers(cycles, rerender)),
    table([
      { label: '역량', render: (r) => [h('span', { class: 'compare-name' }, r.competency.name), r.excluded ? h('div', { class: 'muted' }, `평가 기간 중 이수 ${r.excluded}명 제외`) : null] },
      { label: '들은 직원', render: (r) => groupCell(r.trained, r.comparable) },
      { label: '듣지 않은 직원', render: (r) => groupCell(r.others, r.comparable) },
      { label: '변화 차이', render: gapCell },
      { label: '연결된 과정', render: (r) => r.courses.join(', ') || h('span', { class: 'warn-text' }, '맞는 과정 없음') },
    ], rows, '사용 중인 역량 항목이 없습니다.'),
    notes(cycles))
}
