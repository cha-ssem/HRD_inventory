// 대시보드 질문 3개의 화면 조각 (Step 5)
import { attendanceTrend, leaveWeeks, todoList } from '../../domain/dashboardQuestions.js'
import { createViewState, section, table } from '../components.js'
import { clear, h } from '../dom.js'

const LEAVES_SHOWN = 8
// 눌러 둔 주. 시트에서 기록을 받아 화면이 다시 그려져도 남는다
const view = createViewState({ week: '' })

const shortDate = (iso) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`
const period = ({ startDate, endDate }) => (startDate === endDate ? shortDate(startDate) : `${shortDate(startDate)}~${shortDate(endDate)}`)

const courseItem = (course, urgent) => h('li', { class: urgent ? 'urgent' : '' },
  h('a', { href: '#/training?tab=mandatory' }, course.title),
  h('span', {}, ` ${course.count}명 남음`))

const leaveItems = (leaves) => [
  ...leaves.slice(0, LEAVES_SHOWN).map((r) => h('li', {}, h('span', { class: 'todo-date' }, period(r)), ` ${r.name} (${r.dept})`)),
  leaves.length > LEAVES_SHOWN ? h('li', {}, `외 ${leaves.length - LEAVES_SHOWN}건`) : null,
]

export const todoSection = (state, today) => {
  const todo = todoList(state, today)
  const none = (text) => h('p', { class: 'muted' }, text)
  return section('이번 주에 챙겨야 할 일은?', h('div', { class: 'two-col todo' },
    h('div', {}, h('h3', {}, `남은 의무교육 (올해 ${todo.daysLeft}일 남음)`),
      todo.courses.length ? h('ul', {}, todo.courses.map((c) => courseItem(c, todo.urgent))) : none('남은 의무교육이 없습니다.')),
    h('div', {}, h('h3', {}, h('a', { href: '#/attendance?tab=leave' }, '이번 주·다음 주 휴가')),
      todo.leaves.length ? h('ul', {}, leaveItems(todo.leaves)) : none('예정된 휴가가 없습니다.'))))
}

const weekPeople = (week) => [
  h('h3', {}, `${shortDate(week.start)}~${shortDate(week.end)} 휴가 ${week.people.length}명`),
  table([
    { label: '이름', render: (p) => p.name },
    { label: '부서', render: (p) => p.dept },
    { label: '날짜', render: (p) => p.periods.map(period).join(', ') },
  ], week.people, '이 주에 쉬는 사람이 없습니다.'),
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
    h('span', { class: 'week-fill', style: `height: ${max ? (count / max) * 100 : 0}px` })),
  h('span', { class: 'week-label' }, label))
}

export const leaveSection = (state, today) => {
  const weeks = leaveWeeks(state, today)
  const max = Math.max(...weeks.map((w) => w.people.length))
  const listBox = h('div', { class: 'week-people', 'aria-live': 'polite' })
  const bars = h('div', { class: 'week-chart', role: 'group', 'aria-label': '주마다 쉬는 사람 수' })
  const refresh = () => {
    const chosen = weeks.find((w) => w.start === view.get().week)
    clear(listBox).append(...(chosen ? weekPeople(chosen) : []))
    bars.querySelectorAll('button').forEach((el) => el.setAttribute('aria-pressed', String(el.dataset.week === chosen?.start)))
  }
  const onSelect = (start) => { view.set({ week: view.get().week === start ? '' : start }); refresh() }
  bars.append(...weeks.map((week, i) => weekBar(week, i, max, onSelect)))
  refresh()
  return section('휴가가 몰리는 주는?',
    h('p', { class: 'muted' }, max ? '주마다 쉬는 사람 수입니다. 막대를 누르면 누가 쉬는지 나옵니다.' : '앞으로 8주 동안 입력된 휴가가 없습니다.'),
    bars, listBox)
}

const changeText = (change) => {
  if (change === 0) return '변화 없음'
  return change > 0 ? `▲ ${change}` : `▼ ${-change}`
}

export const trendSection = (state, today) => section('지각·결근이 늘어난 부서는?',
  table([
    { label: '부서', render: (r) => h('a', { href: `#/departments?id=${r.dept.id}` }, r.dept.name) },
    { label: '그 전 30일', class: 'num', render: (r) => `${r.previous}건` },
    { label: '최근 30일', class: 'num', render: (r) => `${r.recent}건` },
    { label: '변화', class: 'num', render: (r) => h('span', { class: r.alert ? 'trend-alert' : '' }, changeText(r.change)) },
  ], attendanceTrend(state, today), '사용 중인 부서가 없습니다.'))
