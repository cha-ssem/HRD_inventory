import { findCourse } from '../../domain/courses.js'
import { yearOf } from '../../domain/dates.js'
import { employeeTraining } from '../../domain/employeeTraining.js'
import { findEmployee, recordsAfter, retireEmployee, updateEmployee } from '../../domain/employees.js'
import { annualLeaveBalance, findLeaveType } from '../../domain/leave.js'
import { departmentName } from '../../domain/organization.js'
import { employeeResults } from '../../domain/reviews.js'
import {
  badge, field, input, pageHeader, section, table,
} from '../components.js'
import { formatNumber, h, readForm } from '../dom.js'
import { confirmDialog, runAction } from '../feedback.js'
import { employeeFields } from './employeeForm.js'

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

const sorted = (list, key) => list.toSorted((a, b) => b[key].localeCompare(a[key]))
const cancelledMark = (r) => (r.cancelled ? badge('취소', 'muted') : '')

const trainingTable = (state, emp) => table([
  { label: '교육일', render: (r) => r.date },
  { label: '과정', render: (r) => findCourse(state, r.courseId)?.title ?? '(삭제된 과정)' },
  { label: '시간', class: 'num', render: (r) => formatNumber(r.hours) },
  { label: '이수', render: (r) => (r.completed ? '이수' : '미이수') },
  { label: '', render: cancelledMark },
], sorted(state.enrollments.filter((r) => r.employeeId === emp.id), 'date'), '교육 기록이 없습니다.')

const trainingSummary = (state, emp, today) => {
  const { years, mandatoryIncomplete } = employeeTraining(state, emp.id, yearOf(today))
  const [current, ...past] = years
  return h('div', { class: 'training-summary' },
    h('p', {}, h('strong', {}, `${current.year}년 이수 ${formatNumber(current.hours)}시간 (${current.count}건)`),
      ...past.map((y) => ` · ${y.year}년 ${formatNumber(y.hours)}시간`)),
    mandatoryIncomplete.length
      ? h('p', { class: 'warn-text' }, `${current.year}년 못 마친 의무교육: `,
        mandatoryIncomplete.map((m) => `${m.title} (${formatNumber(m.done)} / ${formatNumber(m.required)}시간)`).join(', '))
      : h('p', { class: 'muted' }, `${current.year}년 의무교육을 모두 마쳤습니다.`))
}

const scoreText = (s) => h('span', {}, `${s.score} / ${s.competency?.scaleMax ?? ''}`,
  s.previous ? h('div', { class: 'muted' }, `수정본 v${s.version} · 이전 ${s.previous.score}점`) : '')

const commentText = (s) => h('span', {}, s.comment,
  s.previous ? h('div', { class: 'muted' }, `수정 사유: ${s.previous.reason}`) : '')

const leaveSection = (state, emp, today) => {
  const balance = annualLeaveBalance(state, emp.id, today)
  return section('휴가와 연차',
    h('p', {}, `연차 기간 ${balance.periodStart} ~ ${balance.periodEnd} · 발생 ${formatNumber(balance.granted)}일 · 사용 ${formatNumber(balance.used)}일 · `,
      h('strong', {}, `잔여 ${formatNumber(balance.remaining)}일`)),
    table([
      { label: '기간', render: (r) => (r.startDate === r.endDate ? r.startDate : `${r.startDate} ~ ${r.endDate}`) },
      { label: '종류', render: (r) => findLeaveType(state, r.leaveTypeId)?.name ?? '' },
      { label: '일수', class: 'num', render: (r) => formatNumber(r.days) },
      { label: '', render: cancelledMark },
    ], sorted(state.leaves.filter((r) => r.employeeId === emp.id), 'startDate'), '휴가 기록이 없습니다.'))
}

const attendanceTable = (state, emp) => table([
  { label: '날짜', render: (r) => r.date },
  { label: '구분', render: (r) => r.type },
  { label: '메모', render: (r) => r.note },
  { label: '', render: cancelledMark },
], sorted(state.attendance.filter((r) => r.employeeId === emp.id), 'date').slice(0, 20), '근태 기록이 없습니다.')

const changeText = (value) => (value === null ? '' : `${value > 0 ? '▲' : value < 0 ? '▼' : ''}${formatNumber(Math.abs(value))}`)

const reviewSection = (state, emp) => {
  const results = employeeResults(state, emp.id)
  if (results.length === 0) return section('역량 평가 결과', h('p', { class: 'muted' }, '평가 기록이 없습니다.'))
  return section('역량 평가 결과', results.map((r) => h('div', { class: 'review-block' },
    h('h3', {}, `${r.cycle.name} · 평균 ${formatNumber(r.average)}점 `, r.change === null ? '' : h('span', { class: 'muted' }, `(지난 회차 대비 ${changeText(r.change)})`), ' ', badge(r.cycle.status, r.cycle.status === '확정' ? 'ok' : 'warn')),
    table([
      { label: '역량', render: (s) => s.competency?.name ?? '' },
      { label: '점수', class: 'num', render: scoreText },
      { label: '변화', class: 'num', render: (s) => changeText(s.change) },
      { label: '의견', render: commentText },
    ], r.scores))))
}

export const renderEmployeeDetail = ({ store, state, params, today }) => {
  const emp = findEmployee(state, params.id)
  if (!emp) return h('div', {}, pageHeader('직원 정보'), section('', h('p', {}, '직원을 찾을 수 없습니다. ', h('a', { href: '#/employees' }, '직원 목록으로'))))
  return h('div', {},
    pageHeader(`${emp.name} (${emp.empNo})`, `${departmentName(state, emp.deptId)} · ${emp.rank} · 입사 ${emp.hireDate}${emp.leaveDate ? ` · 퇴사 ${emp.leaveDate}` : ''}`,
      h('a', { class: 'btn', href: '#/employees' }, '목록으로')),
    h('div', { class: 'two-col' },
      section('기본 정보', editForm(state, store, emp), emp.status === '퇴사' ? h('p', { class: 'muted' }, '퇴사한 직원입니다.') : h('div', { class: 'danger-zone' }, h('p', { class: 'muted' }, '퇴사할 때만 씁니다. 지난 기록은 그대로 남습니다.'), retireForm(store, emp, today))),
      leaveSection(state, emp, today)),
    section('교육 이력', trainingSummary(state, emp, today), trainingTable(state, emp)),
    section('최근 근태 (20건)', attendanceTable(state, emp)),
    reviewSection(state, emp))
}
