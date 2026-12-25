// 근태·휴가 → 연차 잔여
import { leaveBalances } from '../../domain/leaveBalances.js'
import { badge, createViewState, inlineField, select } from '../components.js'
import { formatNumber, h } from '../dom.js'
import { splitTable } from '../splitTable.js'

const view = createViewState({ balanceDept: '', balanceSort: '' })

const remainingCell = ({ remaining }) => (remaining < 0
  ? h('span', { class: 'warn-text' }, badge('초과', 'warn'), ' ', h('strong', {}, formatNumber(remaining)))
  : h('strong', {}, formatNumber(remaining)))

const ruleText = (rule) => `규칙: 1년 미만 ${rule.firstYearMonthly ? '월 1일(최대 11일)' : '없음'}, 1년 이상 ${rule.base}일, ${rule.addEveryYears}년마다 1일 가산, 최대 ${rule.max}일. 회사 규정에 맞게 설정에서 바꿉니다.`

export const balancePanel = (state, today, rerender) => {
  const { balanceDept, balanceSort } = view.get()
  const onChange = (event) => { view.set({ [event.target.name]: event.target.value }); rerender() }
  return h('section', { class: 'panel' }, h('div', { class: 'panel-tools' }, h('h2', {}, `연차 잔여 (${today} 기준)`),
    h('div', { class: 'filters' },
      inlineField('부서', select('balanceDept', [['', '전체'], ...state.departments.map((d) => [d.id, d.name])], balanceDept, { onChange })),
      inlineField('순서', select('balanceSort', [['', '직원 목록 순'], ['remaining', '잔여가 적은 순']], balanceSort, { onChange })))),
    splitTable([
      { label: '이름', render: (r) => h('a', { href: `#/employee?id=${r.emp.id}` }, r.emp.name) },
      { label: '발생', class: 'num', render: (r) => formatNumber(r.granted) },
      { label: '사용', class: 'num', render: (r) => formatNumber(r.used) },
      { label: '잔여', class: 'num', render: remainingCell },
      { label: '연차 기간', render: (r) => `${r.periodStart} ~ ${r.periodEnd}` },
    ], leaveBalances(state, today, { deptId: balanceDept, sort: balanceSort }), '조건에 맞는 직원이 없습니다.'),
    h('p', { class: 'muted' }, ruleText(state.settings.annualLeaveRule)))
}
