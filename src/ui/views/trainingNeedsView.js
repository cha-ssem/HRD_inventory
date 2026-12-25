// 역량 평가 「교육 추천」 탭 (Step 6-1). 평가 점수가 보이므로 대시보드·부서 현황에서는 연결하지 않는다.
import { departmentName } from '../../domain/organization.js'
import { peopleLowIn, trainingNeeds } from '../../domain/trainingNeeds.js'
import {
  badge, button, createViewState, section, table,
} from '../components.js'
import { formatNumber, h } from '../dom.js'

const noCourse = () => h('span', { class: 'warn-text' }, '맞는 과정 없음')

const courseList = (courses) => (courses.length
  ? courses.map((c) => h('div', {}, c.title, c.done ? [' ', badge('이수함')] : null))
  : noCourse())

// 왼쪽에서 고른 역량. 비어 있으면 낮은 인원이 가장 많은 역량, ALL이면 전체 직원
const ALL = 'all'
const view = createViewState({ picked: '' })
const pressed = (on) => ({ 'aria-pressed': String(on) })

const summaryTable = (rows, picked, pick) => table([
  { label: '역량', render: (r) => button(r.competency.name, () => pick(r.competency.id), 'btn-pick', pressed(picked === r.competency.id)) },
  { label: '평균', class: 'num', render: (r) => `${formatNumber(r.average)} / ${r.competency.scaleMax}` },
  { label: '낮은 인원', class: 'num', render: (r) => `${r.lowCount} / ${r.evaluated}명` },
  { label: '연결된 과정', render: (r) => r.courses.join(', ') || noCourse() },
], rows)

// 한 사람의 낮은 역량이 여러 개면 이름은 첫 줄에만 적는다
const peopleTable = (state, people) => table([
  { label: '이름', render: (r) => (r.first ? h('a', { href: `#/employee?id=${r.employee.id}` }, r.employee.name) : '') },
  { label: '부서', render: (r) => (r.first ? departmentName(state, r.employee.deptId) : '') },
  { label: '낮은 역량', render: (r) => r.competency.name },
  { label: '점수', class: 'num', render: (r) => `${r.score} / ${r.competency.scaleMax}` },
  { label: '추천 과정', render: (r) => courseList(r.courses) },
  { label: '평가 회차', render: (r) => (r.first ? r.cycle.name : '') },
], people.flatMap(({ employee, cycle, lows }) => lows.map((low, i) => ({ ...low, employee, cycle, first: i === 0 }))), '점수가 낮은 역량이 있는 직원이 없습니다.')

const personNotes = ({ done, notTarget }) => [
  ...done.map((title) => h('div', {}, badge('이수함'), ` ${title}`)),
  ...notTarget.map((title) => h('div', { class: 'muted' }, `대상 부서 아님: ${title}`)),
]

const lowPanel = (state, people, row) => {
  const low = peopleLowIn(state, people, row.competency.id)
  return [
    h('h2', {}, `「${row.competency.name}」 점수가 낮은 직원 (${low.length}명)`),
    h('p', {}, '추천 과정: ', row.courses.length ? h('strong', {}, row.courses.join(', ')) : noCourse()),
    table([
      { label: '이름', render: (r) => h('a', { href: `#/employee?id=${r.employee.id}` }, r.employee.name) },
      { label: '부서', render: (r) => departmentName(state, r.employee.deptId) },
      { label: '점수', class: 'num', render: (r) => `${r.score} / ${row.competency.scaleMax}` },
      { label: '평가 회차', render: (r) => r.cycle.name },
      { label: '참고', render: personNotes },
    ], low, '점수가 낮은 직원이 없습니다.'),
  ]
}

export const trainingNeedsPanel = (state, rerender) => {
  const { evaluated, competencies, people } = trainingNeeds(state)
  if (!evaluated) return section('교육 추천', h('p', { class: 'muted' }, '확정한 평가가 없습니다. [역량 항목·회차]에서 회차를 확정하면 추천이 나옵니다.'))
  const showAll = view.get().picked === ALL
  const row = competencies.find((r) => r.competency.id === view.get().picked) ?? competencies[0]
  const pick = (picked) => { view.set({ picked }); rerender() }
  return h('div', { class: 'two-col dense needs-layout' },
    h('section', { class: 'panel needs-summary' },
      h('div', { class: 'panel-head' }, h('h2', {}, '역량별 요약'), button(`전체 직원 보기 (${people.length}명)`, () => pick(ALL), 'btn-small', pressed(showAll))),
      h('p', { class: 'muted' }, '역량을 누르면 점수가 낮은 직원이 나옵니다. 직원마다 가장 최근에 확정한 평가로 계산하고, 척도의 절반 이하(5점이면 2점 이하)를 낮은 점수로 봅니다.'),
      summaryTable(competencies, showAll ? ALL : row.competency.id, pick),
      competencies.some((r) => !r.courses.length)
        ? h('p', { class: 'table-note' }, '「맞는 과정 없음」은 ', h('a', { href: '#/courses' }, '교육과정'), '에서 「키우는 역량」을 체크하면 연결됩니다.') : null),
    h('section', { class: 'panel needs-people' },
      showAll ? [h('h2', {}, `직원별 추천 (${people.length}명)`), peopleTable(state, people)] : lowPanel(state, people, row),
      h('p', { class: 'muted table-note' }, '「이수함」은 그 평가가 끝난 뒤에 이미 들은 과정입니다.')))
}
