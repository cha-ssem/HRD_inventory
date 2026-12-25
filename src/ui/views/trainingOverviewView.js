// 역량 평가 「교육 추천·전후 비교」 탭. 평가 점수가 보이므로 대시보드·부서 현황에서는 연결하지 않는다.
// 전후 비교는 누구의 점수인지 짐작할 수 없게 만든 표라, 직원 이름은 역량을 눌렀을 때만 보여 준다.
import { MIN_GROUP } from '../../domain/trainingComparison.js'
import { trainingOverview } from '../../domain/trainingOverview.js'
import {
  button, createViewState, inlineField, section, select, table,
} from '../components.js'
import { formatNumber, h } from '../dom.js'
import { noCourse, peoplePanel } from './trainingPeople.js'

// picked: 누른 역량. 비어 있으면 직원을 숨기고, ALL이면 전체 직원
const ALL = 'all'
const view = createViewState({ beforeId: '', afterId: '', picked: '', howTo: false })
// 다른 화면에 다녀오면 직원 이름을 다시 숨긴다
window.addEventListener('hashchange', () => view.set({ picked: '' }))

const signed = (value) => (value > 0 ? `+${formatNumber(value)}` : formatNumber(value).replace('-', '−'))

const groupCell = (group, comparable) => (comparable
  ? h('span', {}, h('span', { class: 'muted group-count' }, `${group.count}명 `), `${group.before.toFixed(1)} → ${group.after.toFixed(1)} `, h('strong', {}, `(${signed(group.change)})`))
  : h('span', { class: 'muted' }, `${group.count}명`))

const cyclePickers = ({ befores, afters, before, after }, rerender) => {
  const options = (cycles) => cycles.map((c) => [c.id, c.name])
  const onChange = (event) => { view.set({ [event.target.name]: event.target.value }); rerender() }
  return [
    inlineField('전 회차', select('beforeId', options(befores), before.id, { onChange })),
    inlineField('후 회차', select('afterId', options(afters), after.id, { onChange }))]
}

const howTo = ({ before, after }) => h('details', { class: 'fold', open: view.get().howTo, onToggle: (event) => view.set({ howTo: event.target.open }) },
  h('summary', {}, '계산 방법'),
  h('ul', { class: 'compare-notes muted' },
    h('li', {}, '최근 평가: 직원마다 가장 최근에 확정한 평가로 계산하고, 척도의 절반 이하(5점이면 2점 이하)를 낮은 점수로 봅니다.'),
    before ? h('li', {}, `들은 직원: ${before.name} 평가가 끝난 뒤부터 ${after.name} 평가가 시작하기 전까지 연결된 과정을 이수한 직원입니다. 두 회차에 모두 점수가 있는 직원만 셉니다.`) : null,
    h('li', {}, '평가 기간 중에 이수한 직원은 점수를 매기기 전에 들었는지 알 수 없어 양쪽에서 모두 뺍니다.'),
    h('li', {}, '변화 차이는 들은 직원의 변화에서 듣지 않은 직원의 변화를 뺀 값입니다. 점수가 낮던 직원은 교육과 상관없이 오르기도 합니다.'),
    h('li', {}, '평가 척도를 중간에 바꾼 역량은 비교가 맞지 않을 수 있습니다.')))

const courseCell = ({ courses, stopped }) => [
  courses.length ? courses.join(', ') : noCourse(),
  stopped.length ? h('div', { class: 'muted' }, `사용 중지: ${stopped.join(', ')}`) : null,
]

const comparisonColumns = [
  { label: '들은 직원', class: 'group-start', render: ({ comparison: c }) => [groupCell(c.trained, c.comparable), c.excluded ? h('div', { class: 'muted' }, `평가 기간 중 이수 ${c.excluded}명 제외`) : null] },
  { label: '듣지 않은 직원', render: ({ comparison: c }) => groupCell(c.others, c.comparable) },
  { label: '변화 차이', render: ({ comparison: c }) => (c.comparable ? h('strong', {}, signed(c.gap)) : h('span', { class: 'muted' }, '비교할 수 없음')) },
]

const overviewTable = ({ rows, cycles }, picked, pick) => table([
  { label: '역량', render: ({ competency: c }) => button(c.name, () => pick(c.id), 'btn-pick', { 'aria-pressed': String(picked === c.id), dataset: { pick: c.id } }) },
  { label: '평균', class: 'num group-start', render: (r) => (r.average === null ? '-' : `${formatNumber(r.average)} / ${r.competency.scaleMax}`) },
  { label: '낮은 인원', class: 'num', render: (r) => (r.evaluated ? `${r.lowCount} / ${r.evaluated}명` : '-') },
  { label: '연결된 과정', class: 'group-start needs-courses', render: courseCell },
  ...(cycles ? comparisonColumns : []),
], rows, '사용 중인 역량 항목이 없습니다.', [
  { label: '', span: 1 }, { label: '최근 평가', span: 2 }, { label: '', span: 1 },
  ...(cycles ? [{ label: `교육 전후 (${cycles.before.name} → ${cycles.after.name})`, span: 3 }] : []),
])

const footNotes = ({ rows, cycles }) => [
  h('p', { class: 'table-note' }, cycles
    ? `교육 전후는 양쪽이 각각 ${MIN_GROUP}명 이상일 때만 비교합니다. 차이가 크다고 교육 덕분이라고 단정할 수는 없습니다.`
    : '교육 전후를 비교하려면 기간이 겹치지 않는 확정한 평가 회차가 두 개 있어야 합니다. [역량 항목·회차]에서 회차를 확정하면 나옵니다.'),
  rows.some((r) => !r.courses.length)
    ? h('p', { class: 'table-note' }, '「맞는 과정 없음」은 ', h('a', { href: '#/courses' }, '교육과정 대시보드'), '에서 「키우는 역량」을 체크하면 연결됩니다.') : null,
]

// 직원 목록이 화면 밖에 생겼을 때만 내려간다. 보이면 누른 역량이 가려지지 않게 그대로 둔다
const showPeople = () => {
  const title = document.querySelector('.needs-people h2')
  if (title && title.getBoundingClientRect().bottom > window.innerHeight) title.scrollIntoView()
}

export const trainingOverviewPanel = (state, rerender) => {
  const { beforeId, afterId, picked } = view.get()
  const data = trainingOverview(state, beforeId, afterId)
  if (!data.evaluated) return section('교육 추천·전후 비교', h('p', { class: 'muted' }, '확정한 평가가 없습니다. [역량 항목·회차]에서 회차를 확정하면 추천이 나옵니다.'))
  const row = data.rows.find((r) => r.competency.id === picked)
  // 다시 누르면 닫는다
  const pick = (id) => {
    view.set({ picked: picked === id ? '' : id })
    rerender()
    document.querySelector(`[data-pick="${id}"]`)?.focus({ preventScroll: true })
    showPeople()
  }
  return [
    h('section', { class: 'panel needs-table grouped-table' },
      h('div', { class: 'panel-tools' },
        h('div', { class: 'title-count' }, h('h2', {}, '역량별 추천과 전후 비교'), h('span', { class: 'muted' }, '역량을 누르면 점수가 낮은 직원이 나옵니다.')),
        h('div', { class: 'filters' }, data.cycles ? cyclePickers(data.cycles, rerender) : null,
          button(`전체 직원 보기 (${data.people.length}명)`, () => pick(ALL), 'btn-small', { 'aria-pressed': String(picked === ALL), dataset: { pick: ALL } }))),
      overviewTable(data, picked, pick), footNotes(data), howTo(data.cycles ?? {})),
    picked === ALL || row ? peoplePanel(state, data.people, row) : null,
  ]
}
