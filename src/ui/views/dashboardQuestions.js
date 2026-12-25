// 대시보드 질문 3개의 화면 조각 (Step 5)
import { attendanceTrend, leaveWeeks, todoList, topRows } from '../../domain/dashboardQuestions.js'
import { createViewState, section, table } from '../components.js'
import { clear, h } from '../dom.js'

const LEAVES_SHOWN = 8
const DEPTS_SHOWN = 5
const BAR_HEIGHT = 76
// 눌러 둔 주. 시트에서 기록을 받아 화면이 다시 그려져도 남는다
const view = createViewState({ week: '' })

const shortDate = (iso) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`
const period = ({ startDate, endDate }) => (startDate === endDate ? shortDate(startDate) : `${shortDate(startDate)}~${shortDate(endDate)}`)
const none = (text) => h('p', { class: 'muted' }, text)

const courseItem = ({ title, count, total }, urgent) => {
  const done = total - count
  return h('li', { class: `course-progress ${urgent ? 'urgent' : ''}` },
    h('a', { href: '#/training?tab=mandatory' }, title),
    h('span', { class: 'course-track', 'aria-hidden': 'true' }, h('span', { class: 'course-fill', style: `width: ${(done / total) * 100}%` })),
    h('span', { class: 'course-count', title: `${count}명 남음` }, `${done}/${total}명 이수`))
}

export const todoSection = (state, today) => {
  const { courses, daysLeft, urgent } = todoList(state, today)
  return section('이번 주에 챙겨야 할 일은?', h('div', { class: 'todo' },
    h('h3', {}, `남은 의무교육 (올해 ${daysLeft}일 남음)`),
    courses.length ? h('ul', {}, courses.map((c) => courseItem(c, urgent))) : none('남은 의무교육이 없습니다.')))
}

const personItem = (dates, { name, dept }) => h('li', {}, h('span', { class: 'leave-date' }, dates), ` ${name} (${dept})`)

const upcomingPeople = (leaves) => {
  const { shown, hidden } = topRows(leaves, LEAVES_SHOWN)
  return [
    h('h3', {}, h('a', { href: '#/attendance?tab=leave' }, '이번 주·다음 주 휴가')),
    leaves.length ? h('ul', {}, shown.map((r) => personItem(period(r), r)), hidden ? h('li', {}, `외 ${hidden}건`) : null) : none('예정된 휴가가 없습니다.'),
  ]
}

const weekPeople = (week) => [
  h('h3', {}, `${shortDate(week.start)}~${shortDate(week.end)} 휴가 ${week.people.length}명`),
  week.people.length ? h('ul', {}, week.people.map((p) => personItem(p.periods.map(period).join(', '), p))) : none('이 주에 쉬는 사람이 없습니다.'),
]

const weekBar = (week, index, max, onSelect) => {
  const count = week.people.length
  const label = index === 0 ? '이번 주' : shortDate(week.start)
  return h('button', {
    type: 'button', class: `week-bar ${week.peak ? 'peak' : ''}`, 'aria-pressed': String(view.get().week === week.start),
    'aria-label': `${shortDate(week.start)}~${shortDate(week.end)} 휴가 ${count}명${week.peak ? ', 가장 많은 주' : ''}`,
    title: `${shortDate(week.start)}~${shortDate(week.end)} · ${count}명`, dataset: { week: week.start }, onClick: () => onSelect(week.start),
  },
  h('span', { class: 'week-plot' },
    h('span', { class: 'week-count' }, count),
    h('span', { class: 'week-fill', style: `height: ${max ? (count / max) * BAR_HEIGHT : 0}px` })),
  h('span', { class: 'week-label' }, label))
}

export const leaveSection = (state, today) => {
  const { leaves } = todoList(state, today)
  const weeks = leaveWeeks(state, today)
  const max = Math.max(...weeks.map((w) => w.people.length))
  const listBox = h('div', { class: 'week-people', 'aria-live': 'polite' })
  const bars = h('div', { class: 'week-chart', role: 'group', 'aria-label': '주마다 쉬는 사람 수' })
  const refresh = () => {
    const chosen = weeks.find((w) => w.start === view.get().week)
    clear(listBox).append(...(chosen ? weekPeople(chosen) : upcomingPeople(leaves)))
    bars.querySelectorAll('button').forEach((el) => el.setAttribute('aria-pressed', String(el.dataset.week === chosen?.start)))
  }
  const onSelect = (start) => { view.set({ week: view.get().week === start ? '' : start }); refresh() }
  bars.append(...weeks.map((week, i) => weekBar(week, i, max, onSelect)))
  refresh()
  const hint = max ? '주마다 쉬는 사람 수입니다. 막대를 누르면 그 주 명단이 나옵니다.' : '앞으로 8주 동안 입력된 휴가가 없습니다.'
  return section('휴가가 몰리는 주는?', h('div', { class: 'leave-split' },
    h('div', {}, h('p', { class: 'muted' }, hint), bars), listBox))
}

const changeText = (change) => {
  if (change === 0) return '변화 없음'
  return change > 0 ? `▲ ${change}` : `▼ ${-change}`
}

// 많이 늘어난 부서부터 몇 곳만 보여 주고 나머지는 부서 현황에서 본다
export const trendSection = (state, today) => {
  const { shown, hidden } = topRows(attendanceTrend(state, today), DEPTS_SHOWN)
  return section('지각·결근이 늘어난 부서는?',
    table([
      { label: '부서', render: (r) => h('a', { href: `#/departments?id=${r.dept.id}` }, r.dept.name) },
      { label: '그 전 30일 → 최근 30일', class: 'num', render: (r) => `${r.previous} → ${r.recent}건` },
      { label: '변화', class: 'num', render: (r) => h('span', { class: r.alert ? 'trend-alert' : '' }, changeText(r.change)) },
    ], shown, '사용 중인 부서가 없습니다.'),
    hidden ? h('p', { class: 'muted' }, `외 ${hidden}곳은 `, h('a', { href: '#/departments' }, '부서 현황'), '에서 봅니다.') : null)
}
