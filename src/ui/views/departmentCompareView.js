// 부서 현황 첫 화면: 회사 전체 카드, 부서 비교 표, 미이수자, 근태 추이
import { yearOf } from '../../domain/dates.js'
import { departmentComparison } from '../../domain/departmentCompare.js'
import { pageHeader, section, statCard, table } from '../components.js'
import { h } from '../dom.js'
import { deptLink, hoursText, num, personLink, zeroDim } from './departmentParts.js'
import { rateText } from './reportParts.js'

const NAMES_SHOWN = 4

const barCell = (share, text, tone = '') => h('span', { class: `bar-cell ${tone}` },
  h('span', { class: 'course-track', 'aria-hidden': 'true' }, h('span', { class: 'course-fill', style: `width: ${share}%` })),
  h('span', { class: 'bar-text' }, text))

const totalCards = (total, year) => h('div', { class: 'stats' },
  statCard(total.suspended ? `전체 재직 인원 (휴직 ${total.suspended}명 포함)` : '전체 재직 인원', `${total.headcount}명`, '#/employees'),
  statCard('오늘 휴가', `${total.leaveToday}명`, '#/attendance?tab=leave'),
  statCard(`${year}년 의무교육 이수율`, rateText(total.mandatory.rate), '#/training?tab=mandatory', total.mandatory.done < total.mandatory.targets ? 'warn' : ''),
  statCard(`${year}년 1인당 교육`, hoursText(total.perPerson), '#/training'))

const compareTable = ({ rows, lowest }, year) => {
  const mostHours = Math.max(...rows.map((r) => r.perPerson), 1)
  return table([
    { label: '부서', render: (r) => deptLink(r.dept) },
    num('재직', (r) => `${r.headcount}명`),
    num('오늘 휴가', (r) => zeroDim(r.leaveToday, '명')),
    { label: `${year}년 의무교육 이수율`, render: ({ dept, mandatory: { rate } }) => barCell(rate ?? 0, rateText(rate), `rate-cell ${lowest.includes(dept.id) ? 'low' : ''}`) },
    { label: `${year}년 1인당 교육`, render: (r) => barCell((r.perPerson / mostHours) * 100, hoursText(r.perPerson)) },
    num('지각', (r) => zeroDim(r.attendance.late)), num('조퇴', (r) => zeroDim(r.attendance.early)), num('결근', (r) => zeroDim(r.attendance.absent)),
  ], rows, '사용 중인 부서가 없습니다.')
}

const missingLine = ({ dept, people }) => {
  const shown = people.length > NAMES_SHOWN ? people.slice(0, NAMES_SHOWN) : people
  const rest = people.length - shown.length
  return h('li', {}, h('span', { class: 'missing-dept' }, dept.name), h('strong', {}, `${people.length}명`),
    h('span', { class: 'missing-names' }, shown.map((p) => h('span', { title: `남은 과정 ${p.courses}개` }, personLink(p))),
      rest ? h('a', { href: `#/departments?id=${dept.id}` }, `외 ${rest}명`) : null))
}

const missingPanel = (missing, year) => section(`${year}년 의무교육을 못 마친 직원`, missing.length
  ? h('ul', { class: 'missing-list' }, missing.map(missingLine))
  : h('p', { class: 'muted' }, '모두 마쳤습니다.'))

// 건수가 많은 달일수록 칸 색이 진하다
const trendPanel = (months, trend) => {
  const most = Math.max(...trend.flatMap((t) => t.counts), 1)
  return section('최근 6개월 근태 (지각·조퇴·결근 합계)', h('div', { class: 'dept-trend' }, table([
    { label: '부서', render: (r) => r.dept.name },
    ...months.map((month, i) => num(`${Number(month.slice(5))}월`, ({ counts }) =>
      h('span', { class: 'heat', style: `--heat: ${Math.round((counts[i] / most) * 40)}%` }, zeroDim(counts[i])))),
  ], trend, '사용 중인 부서가 없습니다.')))
}

export const departmentCompare = (state, today) => {
  const year = yearOf(today)
  const data = departmentComparison(state, today)
  const note = ['지각·조퇴·결근은 이번 달 오늘까지', data.lowest.length ? '주황색은 이수율이 가장 낮은 부서' : '', '부서 이름을 누르면 자세히'].filter(Boolean).join(' · ')
  return h('div', { class: 'compact' },
    pageHeader('부서 현황', `${today} 기준 · 지금 소속한 부서로 계산합니다.`),
    totalCards(data.total, year),
    h('section', { class: 'panel dept-compare' }, h('div', { class: 'panel-head' }, h('h2', {}, '전체 부서 비교'), h('span', { class: 'muted head-note' }, note)), compareTable(data, year)),
    data.rows.length ? h('div', { class: 'two-col' }, missingPanel(data.missing, year), trendPanel(data.months, data.trend)) : null)
}
