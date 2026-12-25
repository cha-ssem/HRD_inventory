import { findCourse } from '../../domain/courses.js'
import { isEmployed } from '../../domain/employees.js'
import { cancelEnrollment, recordEnrollments } from '../../domain/enrollments.js'
import { shortNames } from '../../domain/peopleGroups.js'
import {
  badge, button, createViewState, field, input, section, select, tabs,
} from '../components.js'
import { formatNumber, h, readForm } from '../dom.js'
import { confirmDialog, runAction, toast } from '../feedback.js'
import { recordList, recordListState } from '../recordList.js'
import { certificatePanel } from './certificateView.js'
import { mandatoryPanel, mandatoryYearField } from './mandatoryView.js'

const FIRST_ROWS = 10
const MORE_ROWS = 30
const search = createViewState(recordListState(FIRST_ROWS, MORE_ROWS))

// 부서를 바꾸면 다른 입력은 그대로 두고 직원 목록만 거른다. 「모두 선택」은 보이는 직원에게만
const employeeChecks = (state) => {
  const people = state.employees.filter(isEmployed)
  const names = shortNames(people)
  const items = people.map((e) => h('label', { class: 'check', dataset: { dept: e.deptId }, title: e.empNo },
    h('input', { type: 'checkbox', name: 'employeeIds', value: e.id, 'data-multi': '1' }), names.get(e.id)))
  const group = h('div', { class: 'checks people', role: 'group', 'aria-label': '교육 받은 직원' }, items)
  const applyFilter = (deptId) => items.forEach((item) => { item.hidden = Boolean(deptId) && item.dataset.dept !== deptId })
  const toggleAll = (checked) => items.filter((item) => !item.hidden).forEach((item) => { item.querySelector('input').checked = checked })
  const deptFilter = select('dept', [['', '전체 부서'], ...state.departments.filter((d) => d.active).map((d) => [d.id, d.name])], '', {
    onChange: (event) => applyFilter(event.target.value), 'aria-label': '직원 부서 거르기', 'data-notify': '1',
  })
  return h('div', {},
    h('div', { class: 'actions' }, h('span', { class: 'field-label' }, '직원'), deptFilter, button('모두 선택', () => toggleAll(true), 'btn-small'), button('모두 해제', () => toggleAll(false), 'btn-small')),
    group)
}

const RECORD_FORM = '수강 기록 입력'

// 의무교육 점검에서 넘어온 과정과 미이수자를 미리 골라 둔다. 저장은 사람이 확인하고 [기록]을 눌러야 한다
const fillRecordForm = ({ course, people, date }) => {
  const form = document.querySelector(`form[aria-label="${RECORD_FORM}"]`)
  if (!form) return
  const ids = new Set(people.map((e) => e.id))
  form.elements.courseId.value = course.id
  form.elements.date.value = date
  form.querySelectorAll('input[name=employeeIds]').forEach((box) => { box.checked = ids.has(box.value) })
  form.elements.date.focus()
  toast(`미이수자 ${people.length}명을 골라 두었습니다. 교육일과 실제로 받은 사람을 확인한 뒤 [기록]을 눌러 주세요.`)
}

const startRecording = (prefill, navigate) => {
  // 새 화면을 그린 다음에 채운다 (main.js의 hashchange가 먼저 등록되어 먼저 실행된다)
  window.addEventListener('hashchange', () => fillRecordForm(prefill), { once: true })
  navigate('/training?tab=record')
}

const recordForm = (state, store, today) => {
  const courses = state.courses.filter((c) => c.active).map((c) => [c.id, `${c.title} (${c.hours}시간)`])
  const form = h('form', { class: 'form', 'aria-label': RECORD_FORM, 'data-keep': 'courseId date' },
    h('div', { class: 'grid' },
      field('교육과정', select('courseId', [['', '선택'], ...courses], '', { required: true })),
      field('교육일', input('date', { type: 'date', value: today, required: true })),
      field('이수 시간', input('hours', { type: 'number', min: '0', step: '0.5', placeholder: '비우면 과정 시간' })),
      field('이수 여부', h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'completed', checked: true }), '이수')),
      field('메모', input('note', { maxlength: 100 }))),
    employeeChecks(state),
    h('div', { class: 'actions' }, h('button', { type: 'submit', class: 'btn btn-primary' }, '기록')))
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const { dept, ...data } = readForm(form)
    runAction(store, (s, ctx) => recordEnrollments(s, data, ctx), (count) => `${count}명의 수강 기록을 남겼습니다.`)
  })
  return form
}

const recordsPanel = (state, store) => {
  const byId = new Map(state.employees.map((e) => [e.id, e]))
  const cancel = async (r) => {
    if (await confirmDialog('이 수강 기록을 취소할까요? 기록은 「취소」로 남습니다.', '기록 취소')) {
      runAction(store, (s, ctx) => cancelEnrollment(s, r.id, ctx), '취소했습니다.')
    }
  }
  const columns = [
    { label: '교육일', render: (r) => r.date },
    { label: '과정', render: (r) => findCourse(state, r.courseId)?.title ?? '' },
    { label: '직원', render: (r) => h('a', { href: `#/employee?id=${r.employeeId}` }, byId.get(r.employeeId)?.name ?? '') },
    { label: '시간', class: 'num', render: (r) => formatNumber(r.hours) },
    { label: '이수', render: (r) => (r.completed ? '이수' : '미이수') },
    { label: '', render: (r) => (r.cancelled ? badge('취소', 'muted') : button('취소', () => cancel(r), 'btn-small')) },
  ]
  return recordList({ title: '수강 기록', note: '잘못 입력한 기록은 지우지 않고 취소합니다.', view: search, records: state.enrollments, employees: state.employees, courses: state.courses, columns })
}

const TABS = [['record', '수강 기록'], ['certificate', '수료증으로 기록'], ['mandatory', '의무교육 점검']]

export const renderTraining = ({ store, sync, state, params, today, rerender, navigate }) => {
  const tab = TABS.some(([key]) => key === params.tab) ? params.tab : 'record'
  const content = {
    record: () => h('div', { class: 'entry-layout training-entry' },
      h('div', { class: 'entry-side' }, section('수강 기록 입력', recordForm(state, store, today))), recordsPanel(state, store)),
    certificate: () => certificatePanel({ store, sync, today }),
    mandatory: () => mandatoryPanel(state, today, (prefill) => startRecording(prefill, navigate)),
  }
  return h('div', { class: 'compact' },
    h('div', { class: 'page-head with-tabs' }, h('h1', {}, '교육 이력'), tabs(TABS, tab, (key) => navigate(`/training?tab=${key}`)),
      tab === 'mandatory' ? mandatoryYearField(today, rerender) : null),
    content[tab]())
}
