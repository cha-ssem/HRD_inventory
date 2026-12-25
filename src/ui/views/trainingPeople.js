// 교육 추천·전후 비교의 아래쪽: 누른 역량의 점수가 낮은 직원, 또는 전체 직원의 추천 과정
import { departmentName } from '../../domain/organization.js'
import { peopleLowIn } from '../../domain/trainingNeeds.js'
import { badge, table } from '../components.js'
import { h } from '../dom.js'

export const noCourse = () => h('span', { class: 'warn-text' }, '맞는 과정 없음')

const courseList = (courses) => (courses.length
  ? courses.map((c) => h('div', {}, c.title, c.done ? [' ', badge('이수함')] : null))
  : noCourse())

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
    h('div', { class: 'title-count' }, h('h2', {}, `「${row.competency.name}」 점수가 낮은 직원 (${low.length}명)`),
      h('span', {}, '추천 과정: ', row.courses.length ? h('strong', {}, row.courses.join(', ')) : noCourse())),
    table([
      { label: '이름', render: (r) => h('a', { href: `#/employee?id=${r.employee.id}` }, r.employee.name) },
      { label: '부서', render: (r) => departmentName(state, r.employee.deptId) },
      { label: '점수', class: 'num', render: (r) => `${r.score} / ${row.competency.scaleMax}` },
      { label: '평가 회차', class: 'after-num', render: (r) => r.cycle.name },
      { label: '참고', render: personNotes },
    ], low, '점수가 낮은 직원이 없습니다.'),
  ]
}

// row가 없으면 전체 직원
export const peoplePanel = (state, people, row) => h('section', { class: 'panel needs-people' },
  row ? lowPanel(state, people, row) : [h('h2', {}, `직원별 추천 (${people.length}명)`), peopleTable(state, people)],
  h('p', { class: 'muted table-note' }, '「이수함」은 그 평가가 끝난 뒤에 이미 들은 과정입니다.'))
