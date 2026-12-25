import { EMPLOYEE_CSV_HEADER, importEmployeesCsv } from '../../domain/employeeImport.js'
import { addEmployee, listEmployees } from '../../domain/employees.js'
import { toCsv } from '../../domain/csv.js'
import { departmentName } from '../../domain/organization.js'
import {
  badge, button, pageHeader, section, STATUS_TONE, table,
} from '../components.js'
import { clear, downloadText, h, readFileText, readForm } from '../dom.js'
import { runAction, toast } from '../feedback.js'
import { foldPanel } from '../foldPanel.js'
import { employeeFilterBar, employeeFilters, openWithDept } from './employeeFilters.js'
import { employeeFields } from './employeeForm.js'

const MAX_FILE_BYTES = 1024 * 1024

// 퇴사일 칸은 퇴사자가 목록에 있을 때만 넣는다
const listTable = (state, list) => table([
  { label: '사번', render: (e) => e.empNo },
  { label: '이름', render: (e) => h('a', { href: `#/employee?id=${e.id}` }, e.name) },
  { label: '부서', render: (e) => departmentName(state, e.deptId) },
  { label: '직급', render: (e) => e.rank },
  { label: '직무', render: (e) => e.job },
  { label: '고용 형태', render: (e) => e.employmentType },
  { label: '입사일', render: (e) => e.hireDate },
  ...(list.some((e) => e.leaveDate) ? [{ label: '퇴사일', render: (e) => e.leaveDate || '-' }] : []),
  { label: '상태', render: (e) => badge(e.status, STATUS_TONE[e.status]) },
], list, '조건에 맞는 직원이 없습니다.')

const addForm = (state, store) => {
  const form = h('form', { class: 'form', 'aria-label': '직원 등록' },
    employeeFields(state),
    h('div', { class: 'actions' }, h('button', { type: 'submit', class: 'btn btn-primary' }, '등록')))
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    runAction(store, (s, ctx) => addEmployee(s, readForm(form), ctx), (emp) => `${emp.name} 님을 등록했습니다.`)
  })
  return foldPanel({ id: 'employee-add', label: '직원 등록' }, form)
}

const importPanel = (store) => {
  const fileInput = h('input', { type: 'file', accept: '.csv,text/csv', 'aria-label': '직원 CSV 파일' })
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0]
    fileInput.value = ''
    if (!file) return
    if (file.size > MAX_FILE_BYTES) {
      toast('CSV 파일은 1MB까지 올릴 수 있습니다. 파일을 나눠 주세요.', 'error')
      return
    }
    const text = await readFileText(file)
    const result = store.apply((s, ctx) => importEmployeesCsv(s, text, ctx))
    if (!result.ok) {
      toast(result.error, 'error')
      return
    }
    const { added, errors } = result.value
    toast(`${added}명을 등록했습니다.`)
    errors.slice(0, 5).forEach((message) => toast(message, 'error'))
    if (errors.length > 5) toast(`그 밖에 ${errors.length - 5}줄을 더 등록하지 못했습니다.`, 'error')
  })
  const template = () => downloadText('직원_등록_양식.csv', toCsv([EMPLOYEE_CSV_HEADER, ['HR-2001', '홍길동', '생산', '사원', '조립', '2026-01-02', '정규직']]), 'text/csv;charset=utf-8')
  return foldPanel({ id: 'employee-import', label: 'CSV로 한꺼번에 등록' },
    h('p', { class: 'muted' }, `첫 줄: ${EMPLOYEE_CSV_HEADER.join(', ')}. 부서·직급은 설정에 있는 이름과 같아야 합니다. 엑셀에서는 「CSV UTF-8」로 저장합니다.`),
    h('div', { class: 'actions' }, button('양식 내려받기', template), fileInput))
}

export const renderEmployees = ({ store, state, params }) => {
  openWithDept(params.dept)
  const listBox = h('div', {})
  const count = h('span', { class: 'muted', role: 'status' })
  const refresh = () => {
    const list = listEmployees(store.getState().employees, employeeFilters())
    count.textContent = `${list.length}명`
    clear(listBox).append(listTable(store.getState(), list))
  }
  refresh()
  const { bar, reset } = employeeFilterBar(state, refresh)
  const folds = state.departments.length ? [addForm(state, store), importPanel(store)] : []
  return h('div', { class: 'compact' },
    pageHeader('직원 관리', '퇴사한 직원은 지우지 않고 상태로 남깁니다.', ...folds.map((f) => f.toggle)),
    folds.length ? folds.map((f) => f.panel) : section('', h('p', {}, '먼저 ', h('a', { href: '#/settings?tab=org' }, '설정'), '에서 부서를 만들어 주세요.')),
    h('section', { class: 'panel' },
      h('div', { class: 'panel-tools' }, h('div', { class: 'title-count' }, h('h2', {}, '직원 목록'), count), reset),
      bar, listBox))
}
