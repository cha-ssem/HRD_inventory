import { addCourse, COURSE_CATEGORIES, COURSE_METHODS, updateCourse } from '../../domain/courses.js'
import {
  badge, button, createViewState, field, input, pageHeader, section, select, table,
} from '../components.js'
import { h, readForm } from '../dom.js'
import { runAction } from '../feedback.js'

const editing = createViewState({ id: '' })

const deptChecks = (state, selected) =>
  h('div', { class: 'checks', role: 'group', 'aria-label': '대상 부서' },
    state.departments.filter((d) => d.active).map((d) =>
      h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'targetDeptIds', value: d.id, 'data-multi': '1', checked: selected.includes(d.id) }), d.name)))

// preset: 수료증 화면의 「새 과정으로 등록」에서 넘어온 과정명·시간 (Step 2-4)
const courseForm = (state, store, course, rerender, preset) => {
  const c = course ?? { category: '직무', method: '사내', targetDeptIds: [], ...preset }
  const form = h('form', { class: 'form', 'aria-label': course ? '교육과정 수정' : '교육과정 등록' },
    h('div', { class: 'grid' },
      field('과정명', input('title', { value: c.title ?? '', required: true, maxlength: 60 })),
      field('분류', select('category', COURSE_CATEGORIES, c.category)),
      field('방식', select('method', COURSE_METHODS, c.method)),
      field('교육 시간', input('hours', { type: 'number', min: '0.5', step: '0.5', value: c.hours ?? '', required: true })),
      field('법정 의무교육', h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'mandatory', checked: c.mandatory }), '매년 이수 점검')),
      field('연간 필요 시간', input('requiredHours', { type: 'number', min: '0', step: '0.5', value: c.requiredHours || '' }), '의무교육만'),
      course ? field('사용', h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'active', checked: c.active }), '사용 중')) : null),
    field('대상 부서', deptChecks(state, c.targetDeptIds), '아무것도 고르지 않으면 전체 직원'),
    h('div', { class: 'actions' },
      course ? button('취소', () => { editing.set({ id: '' }); rerender() }) : null,
      h('button', { type: 'submit', class: 'btn btn-primary' }, course ? '저장' : '등록')))
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const data = readForm(form)
    const done = course
      ? runAction(store, (s, ctx) => updateCourse(s, course.id, data, ctx), '저장했습니다.')
      : runAction(store, (s, ctx) => addCourse(s, data, ctx), (created) => `「${created.title}」을 등록했습니다.`)
    if (done && course) {
      editing.set({ id: '' })
      rerender()
    }
  })
  return form
}

const targetText = (state, course) => (course.targetDeptIds.length === 0
  ? '전체'
  : course.targetDeptIds.map((id) => state.departments.find((d) => d.id === id)?.name).join(', '))

export const renderCourses = ({ store, state, params, rerender }) => {
  const preset = params.title && !state.courses.some((c) => c.title === params.title) ? { title: params.title.slice(0, 60), hours: params.hours, method: '외부' } : {}
  const current = state.courses.find((c) => c.id === editing.get().id)
  return h('div', {},
    pageHeader('교육과정', '법정 의무교육의 종류와 시간은 회사 규모·업종에 따라 다르므로, 노무·안전 담당자가 확인한 값으로 등록합니다.'),
    section(current ? `「${current.title}」 수정` : '과정 등록', courseForm(state, store, current, rerender, preset)),
    section('과정 목록', table([
      { label: '과정명', render: (c) => c.title },
      { label: '분류', render: (c) => (c.mandatory ? badge(c.category, 'warn') : c.category) },
      { label: '방식', render: (c) => c.method },
      { label: '시간', class: 'num', render: (c) => c.hours },
      { label: '의무 (연간)', render: (c) => (c.mandatory ? `${c.requiredHours}시간` : '') },
      { label: '대상', render: (c) => targetText(state, c) },
      { label: '상태', render: (c) => (c.active ? '사용' : badge('사용 중지', 'muted')) },
      { label: '', render: (c) => button('수정', () => { editing.set({ id: c.id }); rerender() }, 'btn-small') },
    ], state.courses, '등록된 과정이 없습니다.')))
}
