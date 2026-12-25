// 근태·휴가 → 월별 현황·연차
import { ATTENDANCE_TYPES, attendanceCsv } from '../../domain/attendance.js'
import { monthOf, yearOf } from '../../domain/dates.js'
import { EXPIRING_DAYS, monthlyStatus, periodLeftText } from '../../domain/monthlyStatus.js'
import { departmentName } from '../../domain/organization.js'
import { statusCards } from '../../domain/statusCards.js'
import { badge, button, createViewState, inlineField, input, select, statButton, table } from '../components.js'
import { downloadText, formatNumber, h } from '../dom.js'

const TYPES = ATTENDANCE_TYPES.filter((t) => t !== '출근')
const view = createViewState({ month: '', deptId: '', onlyRecorded: false, sort: '', focus: '' })

const remainingCell = ({ remaining }) => (remaining < 0
  ? h('span', { class: 'warn-text' }, badge('초과', 'warn'), ' ', h('strong', {}, formatNumber(remaining)))
  : h('strong', {}, formatNumber(remaining)))

const leaveRuleNote = (rule) => [h('a', { href: '#/settings?tab=leave' }, '연차 규칙'),
  `: 1년 미만 ${rule.firstYearMonthly ? '월 1일(최대 11일)' : '없음'}, 1년 이상 ${rule.base}일, ${rule.addEveryYears}년마다 1일 가산, 최대 ${rule.max}일`]

// 탭 오른쪽 빈자리에 두는 설명 두 줄
export const monthlyStatusNote = (state, today) => [
  `근태의 휴가는 ${today}까지 쓴 일수이고, 나머지는 횟수입니다.`, h('br'), leaveRuleNote(state.settings.annualLeaveRule),
]

const monthText = (month, today) => `${yearOf(month) === yearOf(today) ? '' : `${yearOf(month)}년 `}${Number(month.slice(5))}월`

// 퇴사자는 연차 칸을 비운다
const leaveColumn = (label, render, extra = {}) => ({ label, class: 'num', ...extra, render: ({ leave }) => (leave ? render(leave) : '-') })

const columnsOf = (state, today) => [
  { label: '이름', render: (r) => h('a', { href: `#/employee?id=${r.employee.id}` }, r.employee.name) },
  { label: '부서', render: (r) => departmentName(state, r.employee.deptId) },
  ...TYPES.map((type, i) => ({ label: type, class: i ? 'num' : 'num group-start', render: (r) => (r.counts[type] ? formatNumber(r.counts[type]) : '') })),
  leaveColumn('발생', (l) => formatNumber(l.granted), { class: 'num group-start' }),
  leaveColumn('사용', (l) => formatNumber(l.used)),
  leaveColumn('잔여', remainingCell),
  leaveColumn('연차 기간', (l) => [`${l.periodStart} ~ ${l.periodEnd} `, h('span', { class: 'muted' }, `(${periodLeftText(l.periodEnd, today)})`)], { class: 'nowrap' }),
]

const filterBar = (state, month, today, rerender) => {
  const { deptId, onlyRecorded, sort } = view.get()
  const change = (patch) => { view.set(patch); rerender() }
  const onChange = (event) => change({ [event.target.name]: event.target.value })
  return h('div', { class: 'filters' },
    inlineField('월', input('month', { type: 'month', value: month, onChange })),
    inlineField('부서', select('deptId', [['', '전체'], ...state.departments.map((d) => [d.id, d.name])], deptId, { onChange })),
    inlineField('순서', select('sort', [['', '직원 목록 순'], ['remaining', '잔여가 적은 순']], sort, { onChange })),
    h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: onlyRecorded, onChange: (event) => change({ onlyRecorded: event.target.checked, focus: '' }) }), '기록 있는 직원만'),
    button('CSV 내려받기', () => downloadText(`근태_${month}.csv`, attendanceCsv(state, { month, asOf: today }), 'text/csv;charset=utf-8')))
}

// 누른 카드에 해당하는 직원만 보인다. 다시 누르면 전체로 돌아간다
const cardRow = (state, month, today, rerender) => {
  const { deptId, focus } = view.get()
  const { issues, leave, over, expiring } = statusCards(state, { month, today, deptId })
  const card = (key, content) => statButton({ ...content, pressed: focus === key, dataset: { card: key }, onClick: () => {
    view.set({ focus: focus === key ? '' : key, onlyRecorded: false, sort: '' })
    rerender()
    document.querySelector(`[data-card=${key}]`)?.focus({ preventScroll: true })
  } })
  const name = monthText(month, today)
  const before = `${issues.sameDay ? '지난달 같은 날까지' : monthText(issues.beforeMonth, today)} ${issues.before}건`
  return h('div', { class: 'stats' },
    card('issues', { label: `${name} 지각·조퇴·결근`, value: `${issues.count}건`, note: before, tone: issues.count > issues.before ? 'warn' : '' }),
    card('leave', { label: `${name} 휴가 사용`, value: `${formatNumber(leave.days)}일`, note: `${leave.people}명` }),
    card('over', { label: '연차 초과', value: `${over.people}명`, tone: over.people ? 'warn' : '' }),
    card('expiring', { label: `곧 없어질 연차 (${EXPIRING_DAYS}일 안)`, value: `${expiring.people}명`, note: expiring.people ? `${formatNumber(expiring.days)}일 남음` : '', tone: expiring.people ? 'warn' : '' }))
}

export const monthlyStatusPanel = (state, today, rerender) => {
  const month = view.get().month || monthOf(today)
  const rows = monthlyStatus(state, { ...view.get(), month, today })
  const groups = [{ label: '', span: 2 }, { label: `${monthText(month, today)} 근태`, span: TYPES.length }, { label: `연차 (${today} 기준)`, span: 4 }]
  const list = h('section', { class: 'panel status-table grouped-table' },
    h('div', { class: 'panel-tools' },
      h('div', { class: 'title-count' }, h('h2', {}, '근태와 연차'), h('span', { class: 'muted' }, `${rows.length}명`)),
      filterBar(state, month, today, rerender)),
    table(columnsOf(state, today), rows, '조건에 맞는 직원이 없습니다.', groups))
  return [cardRow(state, month, today, rerender), list]
}
