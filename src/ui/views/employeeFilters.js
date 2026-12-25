// 직원 관리 → 목록 위 필터 칸과 고른 정렬. 고른 조건은 다른 화면에 다녀와도 남는다
import { EMPLOYMENT_TYPES, showsLeavers, STATUSES, yearsIn } from '../../domain/employees.js'
import { NO_SORT, nextSort } from '../../domain/employeeSort.js'
import { button, createViewState, inlineField, input, select } from '../components.js'
import { h } from '../dom.js'

const DEFAULTS = { query: '', deptId: '', rank: '', employmentType: '', status: 'employed', hireYear: '', leaveYear: '', mail: '', ...NO_SORT }
const ALL = ['', '전체']
const view = createViewState(DEFAULTS)

export const employeeFilters = () => view.get()

// 부서 현황에서 부서를 골라 들어오면 그 부서만 보이게, 전에 고른 조건은 비운다. 정렬은 남긴다
export const openWithDept = (deptId) => {
  const { deptId: current, sortKey, sortDir } = view.get()
  if (deptId && deptId !== current) view.set({ ...DEFAULTS, deptId, sortKey, sortDir })
}

const isDefault = () => Object.entries(DEFAULTS).every(([key, value]) => view.get()[key] === value)

// 주소에 부서가 남아 있으면 화면을 다시 그릴 때 그 부서로 되돌아가므로 주소에서 뺀다
const dropDeptFromAddress = () => {
  if (window.location.hash.startsWith('#/employees?')) window.history.replaceState(null, '', '#/employees')
}

// 고른 해의 직원이 없어져도 고른 값은 목록에 남긴다
const yearOptions = (employees, key, chosen) => {
  const years = yearsIn(employees, key)
  return [ALL, ...(chosen && !years.includes(chosen) ? [chosen, ...years] : years)]
}

const filterFields = (state, onChange) => {
  const { query, deptId, rank, employmentType, status, hireYear, leaveYear, mail } = view.get()
  return [
    inlineField('검색', input('query', { value: query, placeholder: '이름, 사번, 직무', onInput: onChange, type: 'search' })),
    inlineField('부서', select('deptId', [ALL, ...state.departments.map((d) => [d.id, d.name])], deptId, { onChange })),
    inlineField('직급', select('rank', [ALL, ...state.ranks], rank, { onChange })),
    inlineField('고용 형태', select('employmentType', [ALL, ...EMPLOYMENT_TYPES], employmentType, { onChange })),
    inlineField('상태', select('status', [['employed', '재직·휴직'], ALL, ...STATUSES], status, { onChange })),
    inlineField('입사 연도', select('hireYear', yearOptions(state.employees, 'hireDate', hireYear), hireYear, { onChange })),
    inlineField('퇴사 연도', select('leaveYear', yearOptions(state.employees, 'leaveDate', leaveYear), leaveYear, { onChange })),
    inlineField('회사메일', select('mail', [ALL, ['none', '없음'], ['set', '있음']], mail, { onChange })),
  ]
}

// 재직자만 볼 때는 퇴사 연도 칸과 퇴사일 칸이 없으므로 그 조건과 정렬도 푼다
const withoutLeavers = (filters) => (showsLeavers(filters.status) ? {} : { leaveYear: '', ...(filters.sortKey === 'leaveDate' ? NO_SORT : {}) })

// bar: 필터 칸, reset: [조건 지우기], sortBy: 표 제목을 눌렀을 때. 조건이 바뀌면 refresh로 목록만 다시 그린다
export const employeeFilterBar = (state, refresh) => {
  const bar = h('div', { class: 'filters employee-filters', role: 'group', 'aria-label': '직원 필터' })
  const change = (patch) => {
    view.set({ ...patch, ...withoutLeavers({ ...view.get(), ...patch }) })
    if ('deptId' in patch) dropDeptFromAddress()
    sync()
    refresh()
  }
  const reset = button('조건 지우기', () => {
    change(DEFAULTS)
    bar.querySelector('input').focus()
  }, 'btn-small')
  // 고른 조건을 칸에 맞춘다. 칸을 새로 만들지 않아 입력하던 자리가 그대로다
  const sync = () => {
    const filters = view.get()
    bar.querySelectorAll('[name]').forEach((el) => { if (el.value !== filters[el.name]) el.value = filters[el.name] })
    bar.querySelector('[name=leaveYear]').closest('label').hidden = !showsLeavers(filters.status)
    reset.hidden = isDefault()
  }
  bar.append(...filterFields(state, ({ target }) => change({ [target.name]: target.value })))
  sync()
  return { bar, reset, sortBy: (key) => change(nextSort(view.get(), key)) }
}
