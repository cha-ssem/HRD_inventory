import { dashboardStats, departmentTable } from '../../domain/dashboard.js'
import { pageHeader, section, statCard, table } from '../components.js'
import { formatNumber, h } from '../dom.js'

const emptyGuide = () =>
  section('처음 시작하기',
    h('p', {}, '아직 등록된 직원이 없습니다.'),
    h('ol', { class: 'steps' },
      h('li', {}, h('a', { href: '#/settings' }, '설정'), '에서 부서를 만들거나 샘플 데이터를 불러옵니다.'),
      h('li', {}, h('a', { href: '#/employees' }, '직원 관리'), '에서 직원을 등록하거나 CSV로 한꺼번에 등록합니다.'),
      h('li', {}, h('a', { href: '#/courses' }, '교육과정'), '에 법정 의무교육과 직무 교육을 등록합니다.')))

export const renderDashboard = ({ state, today }) => {
  if (state.employees.length === 0) return h('div', {}, pageHeader('대시보드', `${today} 기준`), emptyGuide())
  const stats = dashboardStats(state, today)
  const rows = departmentTable(state, stats.year)
  return h('div', {},
    pageHeader('대시보드', `${today} 기준`),
    h('div', { class: 'stats' },
      statCard('재직 인원', `${stats.headcount}명`, '#/employees'),
      statCard('이번 달 입사 · 퇴사', `${stats.hiredThisMonth} · ${stats.leftThisMonth}명`, '#/employees'),
      statCard('오늘 휴가', `${stats.onLeaveToday}명`, '#/attendance?tab=leave'),
      statCard(`${stats.year}년 의무교육 미이수`, `${stats.mandatoryIncomplete}명`, '#/training?tab=mandatory', stats.mandatoryIncomplete ? 'warn' : '')),
    section(`부서별 인원과 ${stats.year}년 교육 시간`,
      table([
        { label: '부서', render: (r) => h('a', { href: `#/departments?id=${r.dept.id}` }, r.dept.name) },
        { label: '재직 인원', class: 'num', render: (r) => `${r.headcount}명` },
        { label: '교육 시간 (이수)', class: 'num', render: (r) => `${formatNumber(r.hours)}시간` },
        { label: '1인당', class: 'num', render: (r) => `${formatNumber(r.perPerson)}시간` },
      ], rows, '사용 중인 부서가 없습니다.')))
}
