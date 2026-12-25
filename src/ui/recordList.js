// 지난 기록 목록: 직원·기간·과정으로 찾고 [더 보기]로 이어 본다 (근태, 휴가, 교육 이력이 함께 쓴다)
import { searchRecords } from '../domain/recordSearch.js'
import { button, field, input, section, select, table } from './components.js'
import { clear, h } from './dom.js'

const NO_FILTER = { query: '', from: '', to: '', courseId: '' }

// pageSize: 처음 보일 건수, step: [더 보기]로 늘릴 건수
export const recordListState = (pageSize, step = pageSize) => ({ ...NO_FILTER, pageSize, step, limit: pageSize })

const filterBar = (view, courses, refresh, reset) => {
  const { query, from, to, courseId, pageSize } = view.get()
  const onChange = (key) => (event) => { view.set({ [key]: event.target.value, limit: pageSize }); refresh() }
  return h('div', { class: 'filters' },
    field('직원', input('recordQuery', { type: 'search', value: query, placeholder: '이름 또는 사번', onInput: onChange('query') })),
    courses ? field('과정', select('recordCourse', [['', '전체'], ...courses.map((c) => [c.id, c.title])], courseId, { onChange: onChange('courseId') })) : null,
    field('시작일', input('recordFrom', { type: 'date', value: from, onChange: onChange('from') })),
    field('종료일', input('recordTo', { type: 'date', value: to, onChange: onChange('to') })),
    button('조건 지우기', reset))
}

export const recordList = ({ title, view, records, employees, columns, courses, note = '' }) => {
  const bar = h('div', {})
  const results = h('div', {})
  const refresh = () => {
    const { limit, step } = view.get()
    const { rows, error } = searchRecords(records, employees, view.get())
    const left = rows.length - limit
    clear(results).append(
      h('p', { class: error ? 'warn-text' : 'muted', role: 'status' }, error || `${rows.length}건${left > 0 ? ` 중 ${limit}건 표시` : ''}${note && ` · ${note}`}`),
      table(columns, rows.slice(0, limit), '조건에 맞는 기록이 없습니다.'))
    if (left > 0) results.append(h('div', { class: 'actions more' }, button(`${Math.min(left, step)}건 더 보기`, () => { view.set({ limit: limit + step }); refresh() })))
  }
  const draw = () => {
    clear(bar).append(filterBar(view, courses, refresh, () => { view.set({ ...NO_FILTER, limit: view.get().pageSize }); draw() }))
    refresh()
  }
  draw()
  return h('div', { class: 'record-list' }, section(title, bar, results))
}
