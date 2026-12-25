import { dashboardStats } from '../../domain/dashboard.js'
import { pageHeader, section, statCard } from '../components.js'
import { h } from '../dom.js'
import { leaveSection, todoSection, trendSection } from './dashboardQuestions.js'

const emptyGuide = () =>
  section('처음 시작하기',
    h('p', {}, '아직 등록된 직원이 없습니다.'),
    h('ol', { class: 'steps' },
      h('li', {}, '설정에서 ', h('a', { href: '#/settings?tab=org' }, '부서를 만들거나'), ' ', h('a', { href: '#/settings' }, '샘플 데이터를 불러옵니다'), '.'),
      h('li', {}, h('a', { href: '#/employees' }, '직원 관리'), '에서 직원을 등록하거나 CSV로 한꺼번에 등록합니다.'),
      h('li', {}, h('a', { href: '#/courses' }, '교육과정 대시보드'), '에 법정 의무교육과 직무 교육을 등록합니다.')))

export const renderDashboard = ({ state, today }) => {
  if (state.employees.length === 0) return h('div', {}, pageHeader('인사관리 대시보드', `${today} 기준`), emptyGuide())
  const stats = dashboardStats(state, today)
  return h('div', { class: 'compact' },
    pageHeader('인사관리 대시보드', `${today} 기준`),
    h('div', { class: 'stats' },
      statCard('재직 인원', `${stats.headcount}명`, '#/employees'),
      statCard('이번 달 입사 · 퇴사', `${stats.hiredThisMonth} · ${stats.leftThisMonth}명`, '#/employees'),
      statCard('오늘 휴가', `${stats.onLeaveToday}명`, '#/attendance?tab=leave'),
      statCard(`${stats.year}년 의무교육 미이수`, `${stats.mandatoryIncomplete}명`, '#/training?tab=mandatory', stats.mandatoryIncomplete ? 'warn' : '')),
    h('div', { class: 'two-col' }, todoSection(state, today), trendSection(state, today)),
    leaveSection(state, today))
}
