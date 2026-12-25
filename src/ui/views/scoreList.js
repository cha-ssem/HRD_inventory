// 역량 평가 → 점수·결과의 왼쪽: 직원마다 입력 상태와 평균
import { departmentName } from '../../domain/organization.js'
import { SCORE_STATUSES, scoreList } from '../../domain/reviewProgress.js'
import { badge, button, inlineField, select, table } from '../components.js'
import { formatNumber, h } from '../dom.js'

const LIST_ID = 'score-list'
const TONES = { 완료: 'ok', 일부: 'warn' }

const columnsOf = (state, { employeeId, showAverage }, onPick) => [
  { label: '이름', render: ({ employee: e }) => button(e.name, () => onPick(e.id), 'btn-pick', { 'aria-pressed': String(e.id === employeeId), dataset: { employee: e.id } }) },
  { label: '부서', render: ({ employee: e }) => departmentName(state, e.deptId) },
  { label: '상태', render: ({ status }) => badge(status, TONES[status] ?? 'muted') },
  ...(showAverage ? [{ label: '평균', class: 'num', render: ({ average }) => (average === null ? '-' : formatNumber(average)) }] : []),
]

export const scoreListTable = ({ state, view }, cycleId, onPick) =>
  h('div', { id: LIST_ID, class: 'score-list' }, table(columnsOf(state, view.get(), onPick), scoreList(state, cycleId, view.get()), '조건에 맞는 직원이 없습니다.'))

// 상태·순서·평균 보기. 적던 점수가 지워지지 않게 왼쪽 목록만 바꾼다
export const scoreListFilters = (context, cycleId, onPick) => {
  const { view } = context
  const { status, sort, showAverage } = view.get()
  const change = (patch) => {
    view.set(patch)
    averageBox.checked = view.get().showAverage
    sortSelect.value = view.get().sort
    document.getElementById(LIST_ID).replaceWith(scoreListTable(context, cycleId, onPick))
  }
  const averageBox = h('input', { type: 'checkbox', checked: showAverage, onChange: (event) => change({ showAverage: event.target.checked, ...(event.target.checked ? {} : { sort: '' }) }) })
  const sortSelect = select('sort', [['', '직원 목록 순'], ['high', '평균 높은 순'], ['low', '평균 낮은 순']], sort, {
    onChange: (event) => change({ sort: event.target.value, ...(event.target.value ? { showAverage: true } : {}) }),
  })
  return [
    inlineField('상태', select('status', [['', '전체'], ...SCORE_STATUSES.map((s) => [s, s])], status, { onChange: (event) => change({ status: event.target.value }) })),
    inlineField('순서', sortSelect),
    h('label', { class: 'check' }, averageBox, '평균 보기'),
  ]
}
