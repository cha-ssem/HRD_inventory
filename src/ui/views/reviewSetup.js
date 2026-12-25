import {
  addCompetency, addCycle, closeCycle, COMPETENCY_CATEGORIES, updateCompetency,
} from '../../domain/reviews.js'
import {
  badge, button, createViewState, field, input, section, select, table,
} from '../components.js'
import { h, readForm } from '../dom.js'
import { confirmDialog, runAction } from '../feedback.js'

const editing = createViewState({ id: '' })

const competencyForm = (store, comp, rerender) => {
  const c = comp ?? { category: '공통', scaleMax: 5, jobs: [] }
  const form = h('form', { class: 'form', 'aria-label': comp ? '역량 항목 수정' : '역량 항목 등록', 'data-draft': comp?.id },
    h('div', { class: 'grid' },
      field('역량 이름', input('name', { value: c.name ?? '', required: true, maxlength: 30 })),
      field('분류', select('category', COMPETENCY_CATEGORIES, c.category)),
      field('척도 (최고점)', input('scaleMax', { type: 'number', min: 3, max: 10, value: c.scaleMax })),
      field('대상 직무', input('jobs', { value: c.jobs.join(', '), placeholder: '비우면 전체. 예: 검사, 품질보증' })),
      field('설명', input('description', { value: c.description ?? '', maxlength: 100 })),
      comp ? field('사용', h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'active', checked: c.active }), '사용 중')) : null),
    h('div', { class: 'actions' },
      comp ? button('취소', () => { editing.set({ id: '' }); rerender() }) : null,
      h('button', { type: 'submit', class: 'btn btn-primary' }, comp ? '저장' : '등록')))
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const data = readForm(form)
    const done = comp
      ? runAction(store, (s, ctx) => updateCompetency(s, comp.id, data, ctx), '저장했습니다.')
      : runAction(store, (s, ctx) => addCompetency(s, data, ctx), '역량 항목을 등록했습니다.')
    if (done && comp) {
      editing.set({ id: '' })
      rerender()
    }
  })
  return form
}

const cycleForm = (store) => {
  const form = h('form', { class: 'form', 'aria-label': '평가 회차 만들기' },
    h('div', { class: 'grid' },
      field('회차 이름', input('name', { required: true, placeholder: '예: 2027 상반기' })),
      field('시작일', input('startDate', { type: 'date', required: true })),
      field('종료일', input('endDate', { type: 'date', required: true }))),
    h('div', { class: 'actions' }, h('button', { type: 'submit', class: 'btn btn-primary' }, '회차 만들기')))
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    runAction(store, (s, ctx) => addCycle(s, readForm(form), ctx), '회차를 만들었습니다.')
  })
  return form
}

const close = (store, cycle) => async () => {
  if (await confirmDialog(`「${cycle.name}」을 확정할까요? 확정하면 점수를 고칠 수 없습니다.`, '확정')) {
    runAction(store, (s, ctx) => closeCycle(s, cycle.id, ctx), '확정했습니다.')
  }
}

const startEdit = (comp, rerender) => {
  editing.set({ id: comp.id })
  rerender()
  document.querySelector('form[aria-label="역량 항목 수정"] input[name=name]')?.focus()
}

const cyclePanel = (state, store) => section('평가 회차', table([
  { label: '회차', render: (c) => c.name },
  { label: '기간', render: (c) => `${c.startDate} ~ ${c.endDate}` },
  { label: '상태', render: (c) => badge(c.status, c.status === '확정' ? 'ok' : 'warn') },
  { label: '', render: (c) => (c.status === '확정' ? '' : button('확정', close(store, c), 'btn-small')) },
], state.cycles, '평가 회차가 없습니다.'), h('h3', {}, '새 회차'), cycleForm(store))

// 등록 양식은 접어 두고, [수정]을 누르면 그 항목의 양식을 펼친다
const competencyPanel = (state, store, rerender) => {
  const current = state.competencies.find((c) => c.id === editing.get().id)
  return section('역량 항목',
    h('details', { class: 'fold', open: Boolean(current) }, h('summary', {}, current ? `「${current.name}」 수정` : '역량 등록'), competencyForm(store, current, rerender)),
    table([
      { label: '이름', render: (c) => h('div', { class: 'comp-name' }, c.name, c.active ? null : [' ', badge('사용 중지', 'muted')], c.description ? h('div', { class: 'muted' }, c.description) : null) },
      { label: '분류', render: (c) => c.category },
      { label: '척도', class: 'num', render: (c) => `1~${c.scaleMax}` },
      { label: '대상 직무', render: (c) => (c.jobs.length ? c.jobs.join(', ') : '전체') },
      { label: '', render: (c) => button('수정', () => startEdit(c, rerender), 'btn-small') },
    ], state.competencies, '역량 항목이 없습니다.'))
}

export const reviewSetupPanel = (state, store, rerender) =>
  h('div', { class: 'two-col dense setup-layout' }, cyclePanel(state, store), competencyPanel(state, store, rerender))
