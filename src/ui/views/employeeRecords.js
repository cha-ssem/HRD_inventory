// 직원 상세의 기록 칸: 교육, 역량 평가, 휴가, 근태. 최근 기록만 먼저 보여 주고 [모두 보기]로 펼친다
import { findCourse } from '../../domain/courses.js'
import { reviewTables } from '../../domain/employeeReview.js'
import { findLeaveType } from '../../domain/leave.js'
import { badge, button, createViewState, table } from '../components.js'
import { clear, formatNumber, h } from '../dom.js'

const TRAININGS_SHOWN = 5
const RECORDS_SHOWN = 3

// 펼쳐 둔 칸. 시트에서 기록을 받아 다시 그려져도 남고, 다른 직원으로 가면 접힌다
const view = createViewState({ employeeId: '', open: [] })
const isOpen = (key) => view.get().open.includes(key)
const toggleOpen = (key) => view.set({ open: isOpen(key) ? view.get().open.filter((k) => k !== key) : [...view.get().open, key] })
export const showRecordsOf = (employeeId) => { if (view.get().employeeId !== employeeId) view.set({ employeeId, open: [] }) }

// 이 칸만 다시 그려서, 위에서 고치던 정보가 지워지지 않게 한다
const foldPanel = ({ key, title, note = null, canOpen, openLabel, render }) => {
  const body = h('div', {})
  const toggle = button('', () => { toggleOpen(key); draw() }, 'btn-small')
  const draw = () => {
    toggle.textContent = isOpen(key) ? '접기' : openLabel
    toggle.setAttribute('aria-expanded', String(isOpen(key)))
    clear(body).append(render(isOpen(key)))
  }
  draw()
  return h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('div', { class: 'title-count' }, h('h2', {}, title), note), canOpen ? toggle : null), body)
}

const recordPanel = ({ key, title, note, intro = null, rows, limit, columns, empty }) => foldPanel({
  key, title, note, canOpen: rows.length > limit, openLabel: `모두 보기 (${rows.length}건)`,
  render: (open) => h('div', {}, intro, table(columns, open ? rows : rows.slice(0, limit), empty)),
})

const newest = (list, employeeId, key) => list.filter((r) => r.employeeId === employeeId).toSorted((a, b) => b[key].localeCompare(a[key]))
const cancelledMark = (r) => (r.cancelled ? badge('취소', 'muted') : '')

const trainingIntro = ({ years, mandatoryIncomplete }) => {
  const [current, ...past] = years
  return h('div', { class: 'training-summary' },
    h('p', {}, h('strong', {}, `${current.year}년 이수 ${formatNumber(current.hours)}시간 (${current.count}건)`),
      ...past.map((y) => ` · ${y.year}년 ${formatNumber(y.hours)}시간`)),
    mandatoryIncomplete.length
      ? h('p', { class: 'warn-text' }, `${current.year}년 못 마친 의무교육: `,
        mandatoryIncomplete.map((m) => `${m.title} (${formatNumber(m.done)} / ${formatNumber(m.required)}시간)`).join(', '))
      : null)
}

export const trainingPanel = (state, emp, training) => recordPanel({
  key: 'training', title: '교육 이력', intro: trainingIntro(training), limit: TRAININGS_SHOWN,
  rows: newest(state.enrollments, emp.id, 'date'), empty: '교육 기록이 없습니다.',
  columns: [
    { label: '교육일', render: (r) => r.date },
    { label: '과정', render: (r) => findCourse(state, r.courseId)?.title ?? '(삭제된 과정)' },
    { label: '시간', class: 'num', render: (r) => formatNumber(r.hours) },
    { label: '이수', render: (r) => (r.completed ? '이수' : '미이수') },
    { label: '', render: cancelledMark },
  ],
})

export const leavePanel = (state, emp, balance) => recordPanel({
  key: 'leave', title: '휴가', limit: RECORDS_SHOWN,
  note: h('span', { class: 'muted head-note' }, `연차 ${balance.periodStart} ~ ${balance.periodEnd} · 발생 ${formatNumber(balance.granted)}일 · 사용 ${formatNumber(balance.used)}일`),
  rows: newest(state.leaves, emp.id, 'startDate'), empty: '휴가 기록이 없습니다.',
  columns: [
    { label: '기간', render: (r) => (r.startDate === r.endDate ? r.startDate : `${r.startDate} ~ ${r.endDate}`) },
    { label: '종류', render: (r) => findLeaveType(state, r.leaveTypeId)?.name ?? '' },
    { label: '일수', class: 'num', render: (r) => formatNumber(r.days) },
    { label: '', render: cancelledMark },
  ],
})

export const attendancePanel = (state, emp) => recordPanel({
  key: 'attendance', title: '근태', limit: RECORDS_SHOWN, rows: newest(state.attendance, emp.id, 'date'), empty: '근태 기록이 없습니다.',
  columns: [
    { label: '날짜', render: (r) => r.date },
    { label: '구분', render: (r) => r.type },
    { label: '메모', render: (r) => r.note },
    { label: '', render: cancelledMark },
  ],
})

const changeText = (value) => {
  if (value === null) return ''
  if (value === 0) return '0'
  return `${value > 0 ? '▲' : '▼'}${formatNumber(Math.abs(value))}`
}

const noteLines = (note) => [
  note.comment ? h('div', { class: 'muted' }, `${note.cycle}: ${note.comment}`) : null,
  note.reason ? h('div', { class: 'muted' }, `${note.cycle}: 수정본 v${note.version} · 이전 ${note.previousScore}점`) : null,
  note.reason ? h('div', { class: 'muted' }, `수정 사유: ${note.reason}`) : null,
]

const cycleHead = ({ cycle, average }) => [cycle.name, ' ', badge(cycle.status, cycle.status === '확정' ? 'ok' : 'warn'),
  h('div', { class: 'cycle-average' }, `평균 ${formatNumber(average)}점`)]

const reviewTable = ({ cycles, rows }) => table([
  { label: '역량', render: (r) => h('div', {}, r.competency?.name ?? '', r.notes.map(noteLines)) },
  ...cycles.map((c, i) => ({ label: cycleHead(c), class: 'num', render: (r) => (r.scores[i] ? `${r.scores[i].score} / ${r.competency?.scaleMax ?? ''}` : '-') })),
  { label: '변화', class: 'num', render: (r) => changeText(r.change) },
], rows)

export const reviewPanel = (state, emp) => {
  const [recent, ...older] = reviewTables(state, emp.id)
  return foldPanel({
    key: 'review', title: '역량 평가', canOpen: older.length > 0, openLabel: '지난 회차 보기',
    render: (open) => (recent
      ? h('div', { class: 'review-tables' }, reviewTable(recent), open ? older.map(reviewTable) : null)
      : h('p', { class: 'muted' }, '평가 기록이 없습니다.')),
  })
}
