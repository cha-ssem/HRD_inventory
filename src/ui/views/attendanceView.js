import { ATTENDANCE_TYPES, attendanceCsv, cancelAttendance, hasMonthlyRecord, monthlySummary, recordAttendance } from '../../domain/attendance.js'
import { monthOf } from '../../domain/dates.js'
import { isEmployed } from '../../domain/employees.js'
import { cancelLeave, findLeaveType, recordLeave } from '../../domain/leave.js'
import { activeLeaveTypes } from '../../domain/leaveTypes.js'
import { departmentName } from '../../domain/organization.js'
import {
  badge, button, createViewState, field, inlineField, input, section, select, tabs,
} from '../components.js'
import { shortPeriod } from '../dateText.js'
import { downloadText, formatNumber, h, readForm } from '../dom.js'
import { confirmDialog, runAction } from '../feedback.js'
import { recordList, recordListState } from '../recordList.js'
import { splitTable } from '../splitTable.js'
import { balancePanel, leaveRuleNote } from './leaveBalancePanel.js'

const FIRST_ROWS = 10
const MORE_ROWS = 30
const CANCEL_NOTE = '잘못 입력한 기록은 지우지 않고 취소합니다.'
const view = createViewState({ month: '', deptId: '', onlyRecorded: false })
const attendanceSearch = createViewState(recordListState(FIRST_ROWS, MORE_ROWS))
const leaveSearch = createViewState(recordListState(FIRST_ROWS, MORE_ROWS))

const TABS = [['attendance', '근태 입력'], ['leave', '휴가 입력'], ['monthly', '월별 현황'], ['balance', '연차 잔여']]

const employeeOptions = (state) => [['', '선택'], ...state.employees.filter(isEmployed).map((e) => [e.id, `${e.name} (${e.empNo})`])]

const nameOf = (state, id) => state.employees.find((e) => e.id === id)?.name ?? ''

const cancelButton = (store, label, producer) => async () => {
  if (await confirmDialog(`이 ${label} 기록을 취소할까요? 기록은 「취소」로 남습니다.`, '기록 취소')) runAction(store, producer, '취소했습니다.')
}

// 왼쪽에 입력, 오른쪽에 기록
const inputLayout = (left, right) => h('div', { class: 'entry-layout' }, h('div', { class: 'entry-side' }, left), right)

const todayList = (state, rows) => (rows.length
  ? h('ul', { class: 'today-list' }, rows.map((r) => h('li', {}, h('strong', {}, nameOf(state, r.employeeId)), ` ${findLeaveType(state, r.leaveTypeId)?.name ?? ''}`,
    r.startDate === r.endDate ? null : h('span', { class: 'muted' }, ` ${shortPeriod(r)}`))))
  : h('p', { class: 'muted' }, '오늘 휴가인 직원이 없습니다.'))

const attendancePanel = (state, store, today) => {
  const form = h('form', { class: 'form', 'aria-label': '근태 입력', 'data-keep': 'date' },
    h('div', { class: 'grid' },
      field('직원', select('employeeId', employeeOptions(state), '', { required: true })),
      field('날짜', input('date', { type: 'date', value: today, required: true })),
      field('구분', select('type', ATTENDANCE_TYPES, '지각')),
      field('메모', input('note', { maxlength: 100 }))),
    h('div', { class: 'actions' }, h('button', { type: 'submit', class: 'btn btn-primary' }, '기록')))
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    runAction(store, (s, ctx) => recordAttendance(s, readForm(form), ctx), '근태를 기록했습니다.')
  })
  return inputLayout(
    [section('근태 입력', h('p', { class: 'muted' }, '출근이 기본입니다. 지각·조퇴·결근·출장 등 평소와 다른 날만 기록해도 됩니다.'), form)],
    recordList({ title: '근태 기록', note: CANCEL_NOTE, view: attendanceSearch, records: state.attendance, employees: state.employees, columns: [
      { label: '날짜', render: (r) => r.date },
      { label: '직원', render: (r) => nameOf(state, r.employeeId) },
      { label: '구분', render: (r) => r.type },
      { label: '메모', render: (r) => r.note },
      { label: '', render: (r) => (r.cancelled ? badge('취소', 'muted') : button('취소', cancelButton(store, '근태', (s, ctx) => cancelAttendance(s, r.id, ctx)), 'btn-small')) },
    ] }))
}

const leavePanel = (state, store, today) => {
  const form = h('form', { class: 'form', 'aria-label': '휴가 입력', 'data-keep': 'startDate endDate' },
    h('div', { class: 'grid' },
      field('직원', select('employeeId', employeeOptions(state), '', { required: true })),
      field('종류', select('leaveTypeId', activeLeaveTypes(state).map((t) => [t.id, t.name]), 'annual')),
      field('시작일', input('startDate', { type: 'date', value: today, required: true })),
      field('종료일', input('endDate', { type: 'date', value: today, required: true }), '반차는 시작일과 같게'),
      field('메모', input('note', { maxlength: 100 }))),
    h('div', { class: 'actions' }, h('button', { type: 'submit', class: 'btn btn-primary' }, '기록')))
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    runAction(store, (s, ctx) => recordLeave(s, readForm(form), ctx), (r) => `휴가 ${formatNumber(r.days)}일을 기록했습니다.`)
  })
  const todayRows = state.leaves.filter((r) => !r.cancelled && r.startDate <= today && today <= r.endDate)
  const leaveColumns = [
    { label: '기간', render: (r) => (r.startDate === r.endDate ? r.startDate : `${r.startDate} ~ ${r.endDate}`) },
    { label: '직원', render: (r) => nameOf(state, r.employeeId) },
    { label: '종류', render: (r) => findLeaveType(state, r.leaveTypeId)?.name ?? '' },
    { label: '일수', class: 'num', render: (r) => formatNumber(r.days) },
  ]
  return inputLayout(
    [section('휴가 입력', h('p', { class: 'muted' }, '주말은 일수에서 빠집니다. 공휴일은 자동으로 빠지지 않으니, 끼어 있으면 기간을 나눠 입력해 주세요.'), form),
    section(`오늘 휴가 (${todayRows.length}명)`, todayList(state, todayRows))],
    recordList({ title: '휴가 기록', note: CANCEL_NOTE, view: leaveSearch, records: state.leaves, employees: state.employees, columns: [...leaveColumns,
      { label: '', render: (r) => (r.cancelled ? badge('취소', 'muted') : button('취소', cancelButton(store, '휴가', (s, ctx) => cancelLeave(s, r.id, ctx)), 'btn-small')) },
    ] }))
}

const monthlyPanel = (state, today, rerender) => {
  const month = view.get().month || monthOf(today)
  const { deptId, onlyRecorded } = view.get()
  const all = monthlySummary(state, { month, deptId, asOf: today })
  const rows = onlyRecorded ? all.filter(hasMonthlyRecord) : all
  const onChange = (event) => { view.set({ [event.target.name]: event.target.value }); rerender() }
  const types = ATTENDANCE_TYPES.filter((t) => t !== '출근')
  return h('section', { class: 'panel' }, h('div', { class: 'panel-tools' }, h('div', { class: 'title-count' }, h('h2', {}, `${month} 근태 현황`), h('span', { class: 'muted' }, `${rows.length}명`)),
    h('div', { class: 'filters' },
      inlineField('월', input('month', { type: 'month', value: month, onChange })),
      inlineField('부서', select('deptId', [['', '전체'], ...state.departments.map((d) => [d.id, d.name])], deptId, { onChange })),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: onlyRecorded, onChange: (event) => { view.set({ onlyRecorded: event.target.checked }); rerender() } }), '기록 있는 직원만'),
      button('CSV 내려받기', () => downloadText(`근태_${month}.csv`, attendanceCsv(state, { month, asOf: today }), 'text/csv;charset=utf-8')))),
    splitTable([
      { label: '이름', render: (r) => h('a', { href: `#/employee?id=${r.employee.id}` }, r.employee.name) },
      { label: '부서', render: (r) => departmentName(state, r.employee.deptId) },
      ...types.map((type) => ({ label: type, class: 'num', render: (r) => (r.counts[type] ? formatNumber(r.counts[type]) : '') })),
    ], rows, '이 달에 기록이 있는 직원이 없습니다.'))
}

export const renderAttendance = ({ store, state, params, today, rerender, navigate }) => {
  const tab = TABS.some(([key]) => key === params.tab) ? params.tab : 'attendance'
  const panels = {
    attendance: () => attendancePanel(state, store, today),
    leave: () => leavePanel(state, store, today),
    monthly: () => monthlyPanel(state, today, rerender),
    balance: () => balancePanel(state, today, rerender),
  }
  // 표가 한 줄이라도 더 보이게, 표에 딸린 설명은 탭 오른쪽 빈자리에 둔다
  const notes = { monthly: `휴가는 ${today}까지 쓴 일수이고, 나머지는 횟수입니다.`, balance: leaveRuleNote(state.settings.annualLeaveRule) }
  return h('div', { class: 'compact' },
    h('div', { class: 'page-head with-tabs' }, h('h1', {}, '근태·휴가'), tabs(TABS, tab, (key) => navigate(`/attendance?tab=${key}`)),
      notes[tab] ? h('p', { class: 'muted tabs-side head-note' }, notes[tab]) : null),
    panels[tab]())
}
