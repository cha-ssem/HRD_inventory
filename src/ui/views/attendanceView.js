import { ATTENDANCE_TYPES, attendanceCsv, cancelAttendance, monthlySummary, recordAttendance } from '../../domain/attendance.js'
import { monthOf } from '../../domain/dates.js'
import { isEmployed } from '../../domain/employees.js'
import { annualLeaveBalance, cancelLeave, findLeaveType, recordLeave } from '../../domain/leave.js'
import { activeLeaveTypes } from '../../domain/leaveTypes.js'
import { departmentName } from '../../domain/organization.js'
import {
  badge, button, createViewState, field, input, pageHeader, section, select, table, tabs,
} from '../components.js'
import { downloadText, formatNumber, h, readForm } from '../dom.js'
import { confirmDialog, runAction } from '../feedback.js'
import { recordList, recordListState } from '../recordList.js'

const PAGE_SIZE = 30
const view = createViewState({ month: '', deptId: '' })
const attendanceSearch = createViewState(recordListState(PAGE_SIZE))
const leaveSearch = createViewState(recordListState(PAGE_SIZE))

const TABS = [['attendance', '근태 입력'], ['leave', '휴가 입력'], ['monthly', '월별 현황'], ['balance', '연차 잔여']]

const employeeOptions = (state) => [['', '선택'], ...state.employees.filter(isEmployed).map((e) => [e.id, `${e.name} (${e.empNo})`])]

const nameOf = (state, id) => state.employees.find((e) => e.id === id)?.name ?? ''

const cancelButton = (store, label, producer) => async () => {
  if (await confirmDialog(`이 ${label} 기록을 취소할까요? 기록은 「취소」로 남습니다.`, '기록 취소')) runAction(store, producer, '취소했습니다.')
}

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
  return [
    section('근태 입력', h('p', { class: 'muted' }, '출근이 기본입니다. 지각·조퇴·결근·출장 등 평소와 다른 날만 기록해도 됩니다.'), form),
    recordList({ title: '근태 기록', view: attendanceSearch, records: state.attendance, employees: state.employees, columns: [
      { label: '날짜', render: (r) => r.date },
      { label: '직원', render: (r) => nameOf(state, r.employeeId) },
      { label: '구분', render: (r) => r.type },
      { label: '메모', render: (r) => r.note },
      { label: '', render: (r) => (r.cancelled ? badge('취소', 'muted') : button('취소', cancelButton(store, '근태', (s, ctx) => cancelAttendance(s, r.id, ctx)), 'btn-small')) },
    ] }),
  ]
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
  return [
    section('휴가 입력', h('p', { class: 'muted' }, '주말은 일수에서 빠집니다. 공휴일은 자동으로 빠지지 않으니, 끼어 있으면 기간을 나눠 입력해 주세요.'), form),
    section(`오늘 휴가 (${todayRows.length}명)`, table(leaveColumns, todayRows, '오늘 휴가인 직원이 없습니다.')),
    recordList({ title: '휴가 기록', view: leaveSearch, records: state.leaves, employees: state.employees, columns: [...leaveColumns,
      { label: '', render: (r) => (r.cancelled ? badge('취소', 'muted') : button('취소', cancelButton(store, '휴가', (s, ctx) => cancelLeave(s, r.id, ctx)), 'btn-small')) },
    ] }),
  ]
}

const monthlyPanel = (state, today, rerender) => {
  const month = view.get().month || monthOf(today)
  const { deptId } = view.get()
  const rows = monthlySummary(state, { month, deptId })
  const onChange = (event) => { view.set({ [event.target.name]: event.target.value }); rerender() }
  const types = ATTENDANCE_TYPES.filter((t) => t !== '출근')
  return section(`${month} 근태 현황`,
    h('div', { class: 'filters' },
      field('월', input('month', { type: 'month', value: month, onChange })),
      field('부서', select('deptId', [['', '전체'], ...state.departments.map((d) => [d.id, d.name])], deptId, { onChange })),
      button('CSV 내려받기', () => downloadText(`근태_${month}.csv`, attendanceCsv(state, { month }), 'text/csv;charset=utf-8'))),
    table([
      { label: '이름', render: (r) => h('a', { href: `#/employee?id=${r.employee.id}` }, r.employee.name) },
      { label: '부서', render: (r) => departmentName(state, r.employee.deptId) },
      ...types.map((type) => ({ label: type, class: 'num', render: (r) => r.counts[type] || '' })),
    ], rows))
}

const balancePanel = (state, today) => {
  const rows = state.employees.filter(isEmployed).map((emp) => ({ emp, ...annualLeaveBalance(state, emp.id, today) }))
  const rule = state.settings.annualLeaveRule
  return section(`연차 잔여 (${today} 기준)`,
    h('p', { class: 'muted' }, `규칙: 1년 미만 ${rule.firstYearMonthly ? '월 1일(최대 11일)' : '없음'}, 1년 이상 ${rule.base}일, ${rule.addEveryYears}년마다 1일 가산, 최대 ${rule.max}일. 회사 규정에 맞게 설정에서 바꿉니다.`),
    table([
      { label: '이름', render: (r) => h('a', { href: `#/employee?id=${r.emp.id}` }, r.emp.name) },
      { label: '입사일', render: (r) => r.emp.hireDate },
      { label: '연차 기간', render: (r) => `${r.periodStart} ~ ${r.periodEnd}` },
      { label: '발생', class: 'num', render: (r) => formatNumber(r.granted) },
      { label: '사용', class: 'num', render: (r) => formatNumber(r.used) },
      { label: '잔여', class: 'num', render: (r) => h('strong', {}, formatNumber(r.remaining)) },
    ], rows))
}

export const renderAttendance = ({ store, state, params, today, rerender, navigate }) => {
  const tab = TABS.some(([key]) => key === params.tab) ? params.tab : 'attendance'
  const panels = {
    attendance: () => attendancePanel(state, store, today),
    leave: () => leavePanel(state, store, today),
    monthly: () => monthlyPanel(state, today, rerender),
    balance: () => balancePanel(state, today),
  }
  return h('div', {},
    pageHeader('근태·휴가', '잘못 입력한 기록은 지우지 않고 취소합니다. 연차 잔여는 기록에서 바로 계산합니다.'),
    tabs(TABS, tab, (key) => navigate(`/attendance?tab=${key}`)),
    panels[tab]())
}
