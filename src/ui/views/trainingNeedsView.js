// 역량 평가 「교육 추천」 탭 (Step 6-1). 평가 점수가 보이므로 대시보드·부서 현황에서는 연결하지 않는다.
import { departmentName } from '../../domain/organization.js'
import { trainingNeeds } from '../../domain/trainingNeeds.js'
import { badge, section, table } from '../components.js'
import { formatNumber, h } from '../dom.js'

const noCourse = () => h('span', { class: 'warn-text' }, '맞는 과정 없음')

const courseList = (courses) => (courses.length
  ? courses.map((c) => h('div', {}, c.title, c.done ? [' ', badge('이수함')] : null))
  : noCourse())

const summaryTable = (rows) => table([
  { label: '역량', render: (r) => r.competency.name },
  { label: '평가 인원', class: 'num', render: (r) => `${r.evaluated}명` },
  { label: '평균', class: 'num', render: (r) => `${formatNumber(r.average)} / ${r.competency.scaleMax}` },
  { label: '점수가 낮은 인원', class: 'num', render: (r) => `${r.lowCount}명` },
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

export const trainingNeedsPanel = (state) => {
  const { evaluated, competencies, people } = trainingNeeds(state)
  if (!evaluated) return section('교육 추천', h('p', { class: 'muted' }, '확정한 평가가 없습니다. [역량 항목·회차]에서 회차를 확정하면 추천이 나옵니다.'))
  return [
    section('역량별 요약',
      h('p', { class: 'muted' }, '직원마다 가장 최근에 확정한 평가로 계산합니다. 척도의 절반 이하(5점이면 2점 이하)를 낮은 점수로 봅니다.'),
      summaryTable(competencies),
      competencies.some((r) => !r.courses.length)
        ? h('p', {}, '「맞는 과정 없음」은 ', h('a', { href: '#/courses' }, '교육과정'), '에서 「키우는 역량」을 체크하면 연결됩니다.') : null),
    section(`직원별 추천 (${people.length}명)`,
      h('p', { class: 'muted' }, '「이수함」은 그 평가가 끝난 뒤에 이미 들은 과정입니다.'),
      peopleTable(state, people)),
  ]
}
