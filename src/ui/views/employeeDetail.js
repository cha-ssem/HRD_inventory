import { isMandatoryUrgent } from '../../domain/dashboardQuestions.js'
import { yearOf } from '../../domain/dates.js'
import { employeeTraining } from '../../domain/employeeTraining.js'
import { findEmployee, recordsAfter, retireEmployee, updateEmployee } from '../../domain/employees.js'
import { annualLeaveBalance } from '../../domain/leave.js'
import { departmentName } from '../../domain/organization.js'
import { employeeResults } from '../../domain/reviews.js'
import {
  badge, button, field, input, pageHeader, section, statCard, STATUS_TONE,
} from '../components.js'
import { formatNumber, h, readForm } from '../dom.js'
import { confirmDialog, runAction } from '../feedback.js'
import { employeeFields } from './employeeForm.js'
import {
  attendancePanel, leavePanel, reviewPanel, showRecordsOf, trainingPanel,
} from './employeeRecords.js'

const editForm = (state, store, emp) => {
  const form = h('form', { class: 'form', 'aria-label': '직원 정보 수정' },
    employeeFields(state, emp, { withStatus: true }),
    h('div', { class: 'actions' }, h('button', { type: 'submit', class: 'btn btn-primary' }, '저장')))
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    runAction(store, (s, ctx) => updateEmployee(s, emp.id, readForm(form), ctx), '저장했습니다.')
  })
  return form
}

// 퇴사일 이후 기록이 있으면 몇 건을 함께 취소하는지 미리 알린다 (2-0 리뷰 M4)
const retireMessage = (state, emp, leaveDate) => {
  const later = recordsAfter(state, emp.id, leaveDate)
  const base = `${emp.name} 님을 ${leaveDate}자로 퇴사 처리할까요? 지난 기록은 그대로 남습니다.`
  if (later.total === 0) return base
  return `${base} 퇴사일 이후 기록 ${later.total}건(근태 ${later.attendance}, 휴가 ${later.leaves}, 교육 ${later.enrollments})은 함께 「취소」로 바뀝니다.`
}

const retireForm = (store, emp, today) => {
  const form = h('form', { class: 'inline-form', 'aria-label': '퇴사 처리' },
    field('퇴사일', input('leaveDate', { type: 'date', value: today, required: true })),
    h('button', { type: 'submit', class: 'btn btn-danger' }, '퇴사 처리'))
  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const { leaveDate } = readForm(form)
    const yes = await confirmDialog(retireMessage(store.getState(), emp, leaveDate), '퇴사 처리')
    if (yes) runAction(store, (s, ctx) => retireEmployee(s, emp.id, leaveDate, ctx), '퇴사 처리했습니다.')
  })
  return form
}

// 수정 양식은 접어 두고 제목 옆 [정보 수정]으로 펼친다. details라서 다시 그려져도 펼친 상태와 입력이 남는다 (drafts.js)
const editPanel = (state, store, emp, today) => {
  const retire = emp.status === '퇴사'
    ? h('p', { class: 'muted' }, '퇴사한 직원입니다.')
    : h('div', { class: 'danger-zone' }, h('p', { class: 'muted' }, '퇴사할 때만 씁니다. 지난 기록은 그대로 남습니다.'), retireForm(store, emp, today))
  const panel = h('details', { class: 'panel edit-panel', id: 'employee-edit' }, h('summary', {}, '직원 정보 수정'), editForm(state, store, emp), retire)
  const toggle = button('정보 수정', () => { panel.open = !panel.open }, '', { 'aria-expanded': 'false', 'aria-controls': 'employee-edit' })
  panel.addEventListener('toggle', () => toggle.setAttribute('aria-expanded', String(panel.open)))
  return { panel, toggle }
}

const summaryCards = (balance, training, latest, today) => {
  const [thisYear] = training.years
  const remaining = training.mandatoryIncomplete.length
  return h('div', { class: 'stats' },
    statCard('연차 잔여', `${formatNumber(balance.remaining)}일`, '#/attendance?tab=balance', balance.remaining < 0 ? 'warn' : ''),
    statCard(`${thisYear.year}년 교육`, `${formatNumber(thisYear.hours)}시간`, '#/training'),
    statCard('남은 의무교육', `${remaining}개`, '#/training?tab=mandatory', remaining && isMandatoryUrgent(today) ? 'warn' : ''),
    statCard(latest ? `${latest.cycle.name} 평균` : '최근 평가 평균', latest ? `${formatNumber(latest.average)}점` : '-', '#/reviews?tab=results'))
}

const factsText = (state, emp) => [
  departmentName(state, emp.deptId), emp.rank, emp.job, emp.employmentType, `입사 ${emp.hireDate}`, emp.leaveDate ? `퇴사 ${emp.leaveDate}` : '',
].filter(Boolean).join(' · ')

export const renderEmployeeDetail = ({ store, state, params, today }) => {
  const emp = findEmployee(state, params.id)
  if (!emp) return h('div', {}, pageHeader('직원 정보'), section('', h('p', {}, '직원을 찾을 수 없습니다. ', h('a', { href: '#/employees' }, '직원 목록으로'))))
  showRecordsOf(emp.id)
  const edit = editPanel(state, store, emp, today)
  const balance = annualLeaveBalance(state, emp.id, today)
  const training = employeeTraining(state, emp.id, yearOf(today))
  return h('div', { class: 'compact' },
    pageHeader([`${emp.name} (${emp.empNo}) `, badge(emp.status, STATUS_TONE[emp.status])], factsText(state, emp),
      edit.toggle, h('a', { class: 'btn', href: '#/employees' }, '목록으로')),
    edit.panel,
    summaryCards(balance, training, employeeResults(state, emp.id)[0], today),
    h('div', { class: 'two-col dense' }, trainingPanel(state, emp, training), reviewPanel(state, emp)),
    h('div', { class: 'two-col dense' }, leavePanel(state, emp, balance), attendancePanel(state, emp)))
}
