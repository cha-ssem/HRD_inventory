// 부서 현황 (Step 5): 전체 부서 비교와 부서 상세
import { yearOf } from '../../domain/dates.js'
import { isMandatoryUrgent } from '../../domain/dashboardQuestions.js'
import { departmentDetail, departmentOverview, UPCOMING_DAYS } from '../../domain/departmentStatus.js'
import { badge, inlineField, pageHeader, section, select, statCard, table } from '../components.js'
import { courseProgress } from '../courseProgress.js'
import { shortPeriod } from '../dateText.js'
import { formatNumber, h } from '../dom.js'
import { rateText } from './reportParts.js'

// 직원이 이만큼 많은 부서는 한 화면에 들어오게 줄을 더 촘촘히 놓는다
const CROWDED = 8

const deptLink = (dept) => h('a', { href: `#/departments?id=${dept.id}` }, dept.name)
const personLink = ({ id, name }) => h('a', { href: `#/employee?id=${id}` }, name)
const num = (label, render) => ({ label, class: 'num', render })
const hoursText = (hours) => `${formatNumber(hours)}시간`

const attendanceColumns = (pick) => [
  num('지각', (r) => pick(r).late), num('조퇴', (r) => pick(r).early), num('결근', (r) => pick(r).absent),
]

const overview = (state, today) => {
  const year = yearOf(today)
  return h('div', { class: 'compact' },
    pageHeader('부서 현황', `${today} 기준 · 지금 소속한 부서로 계산합니다.`),
    section('전체 부서 비교',
      table([
        { label: '부서', render: (r) => deptLink(r.dept) },
        num('재직', (r) => `${r.headcount}명`),
        num('오늘 휴가', (r) => `${r.leaveToday}명`),
        num(`${year}년 의무교육 이수율`, (r) => rateText(r.mandatory.rate)),
        num(`${year}년 1인당 교육`, (r) => hoursText(r.perPerson)),
        ...attendanceColumns((r) => r.attendance),
      ], departmentOverview(state, today), '사용 중인 부서가 없습니다.'),
      h('p', { class: 'muted' }, '지각·조퇴·결근은 이번 달 오늘까지의 건수입니다. 부서 이름을 누르면 자세히 봅니다.')))
}

const memberTable = (members, year) => table([
  { label: '이름', render: (m) => [personLink(m.employee), m.employee.status === '휴직' ? [' ', badge('휴직')] : null] },
  { label: '직급', render: (m) => m.employee.rank },
  { label: '직무', render: (m) => m.employee.job },
  num(`${year}년 교육`, (m) => hoursText(m.hours)),
  num('남은 의무교육', (m) => (m.remainingCourses.length ? h('span', { title: m.remainingCourses.join(', ') }, `${m.remainingCourses.length}개`) : '없음')),
  num('연차 잔여', (m) => `${formatNumber(m.leaveRemaining)}일`),
], members, '재직 중인 직원이 없습니다.')

const missingNames = (people) => ['미이수: ', ...people.flatMap((e, i) => (i ? [', ', personLink(e)] : [personLink(e)]))]

const courseList = (courses, urgent) => (courses.length
  ? h('ul', {}, courses.map(({ title, done, targets, incomplete }) =>
    courseProgress({ title, done, total: targets, urgent, note: incomplete.length ? missingNames(incomplete) : null })))
  : h('p', { class: 'muted' }, '이 부서가 대상인 의무교육이 없습니다.'))

// 달을 가로로 놓는다. 왼쪽이 오래된 달
const attendanceTable = (months) => {
  const ordered = months.toSorted((a, b) => a.month.localeCompare(b.month))
  return table([
    { label: '', render: (r) => r.label },
    ...ordered.map((m) => num(`${Number(m.month.slice(5))}월`, (r) => m[r.key])),
  ], [{ label: '지각', key: 'late' }, { label: '조퇴', key: 'early' }, { label: '결근', key: 'absent' }])
}

const upcomingList = (upcoming) => (upcoming.length
  ? h('ul', { class: 'date-list' }, upcoming.map((r) => h('li', {}, h('span', { class: 'date-cell' }, shortPeriod(r)), ' ', personLink({ id: r.employeeId, name: r.name }))))
  : h('p', { class: 'muted' }, '예정된 휴가가 없습니다.'))

const detailView = ({ state, today, navigate }, { summary, members, courses, attendanceMonths, upcoming }) => {
  const { dept, headcount, suspended, leaveToday, mandatory, perPerson } = summary
  const year = yearOf(today)
  const listHref = `#/employees?dept=${dept.id}`
  const grid = `two-col dept-main${members.length >= CROWDED ? ' dept-tight' : ''}`
  const options = state.departments.filter((d) => d.active).map((d) => [d.id, d.name])
  return h('div', { class: 'compact' },
    pageHeader(`부서 현황: ${dept.name}`, `${today} 기준 · 지금 소속한 부서로 계산합니다.`,
      inlineField('부서', select('dept', options, dept.id, { onChange: (event) => navigate(`/departments?id=${event.target.value}`) })),
      h('a', { class: 'btn', href: '#/departments' }, '전체 부서'), h('a', { class: 'btn', href: listHref }, '직원 목록')),
    h('div', { class: 'stats' },
      statCard(suspended ? `재직 인원 (휴직 ${suspended}명 포함)` : '재직 인원', `${headcount}명`, listHref),
      statCard('오늘 휴가', `${leaveToday}명`, '#/attendance?tab=leave'),
      statCard(`${year}년 의무교육 이수율`, rateText(mandatory.rate), '#/training?tab=mandatory', mandatory.done < mandatory.targets ? 'warn' : ''),
      statCard(`${year}년 1인당 교육`, hoursText(perPerson), '#/training')),
    h('div', { class: grid },
      section('직원', h('div', { class: 'dept-members' }, memberTable(members, year))),
      section(`${year}년 의무교육`, courseList(courses, isMandatoryUrgent(today)))),
    h('div', { class: grid },
      section('최근 6개월 근태', attendanceTable(attendanceMonths)),
      section(`휴가 예정 (오늘부터 ${UPCOMING_DAYS}일)`, upcomingList(upcoming))))
}

export const renderDepartments = (context) => {
  const { state, today, params } = context
  if (!params.id) return overview(state, today)
  const detail = departmentDetail(state, params.id, today)
  if (detail) return detailView(context, detail)
  return h('div', {}, pageHeader('부서 현황'),
    section('', h('p', {}, '부서를 찾을 수 없습니다. ', h('a', { href: '#/departments' }, '전체 부서 보기'))))
}
