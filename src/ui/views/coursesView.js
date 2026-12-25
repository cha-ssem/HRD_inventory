import { addCourse, competencyIdsOf, COURSE_CATEGORIES, COURSE_METHODS, updateCourse } from '../../domain/courses.js'
import { courseCards, courseRows, periodText } from '../../domain/courseStatus.js'
import {
  badge, button, createViewState, field, input, pageHeader, select, statButton, table,
} from '../components.js'
import { clear, h, readForm } from '../dom.js'
import { rememberBases } from '../drafts.js'
import { runAction } from '../feedback.js'
import { foldPanel } from '../foldPanel.js'

const editing = createViewState({ id: '' })
const view = createViewState({ focus: '' })
const EDIT_SLOT = 'course-edit'
const LIST_AREA = 'course-area'

// 화면 전체를 다시 그리면 등록하던 내용이 사라지므로 수정 양식만 끼우고 뺀다
const closeEdit = () => {
  editing.set({ id: '' })
  clear(document.getElementById(EDIT_SLOT))
}

const deptChecks = (state, selected) =>
  h('div', { class: 'checks', role: 'group', 'aria-label': '대상 부서' },
    state.departments.filter((d) => d.active).map((d) =>
      h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'targetDeptIds', value: d.id, 'data-multi': '1', checked: selected.includes(d.id) }), d.name)))

// 사용 중인 역량과, 이미 연결해 둔 역량(사용 중지했어도)을 보여 준다
const competencyChecks = (state, selected) => {
  const shown = state.competencies.filter((c) => c.active || selected.includes(c.id))
  if (!shown.length) return h('p', { class: 'muted' }, '키우는 역량: 역량 평가 화면에서 역량 항목을 먼저 등록하면 고를 수 있습니다.')
  return field('키우는 역량', h('div', { class: 'checks', role: 'group', 'aria-label': '키우는 역량' },
    shown.map((c) => h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'competencyIds', value: c.id, 'data-multi': '1', checked: selected.includes(c.id) }), c.name))),
  '고르면 역량 평가의 「교육 추천」에 나옵니다. 비워 두어도 됩니다.')
}

// preset: 수료증 화면의 「새 과정으로 등록」에서 넘어온 과정명·시간 (Step 2-4)
const courseForm = (state, store, course, preset, onAdded = () => {}) => {
  const c = course ?? { category: '직무', method: '사내', targetDeptIds: [], ...preset }
  const form = h('form', { class: 'form course-form', 'aria-label': course ? '교육과정 수정' : '교육과정 등록', 'data-draft': course?.id },
    h('div', { class: 'grid' },
      field('과정명', input('title', { value: c.title ?? '', required: true, maxlength: 60 })),
      field('분류', select('category', COURSE_CATEGORIES, c.category)),
      field('방식', select('method', COURSE_METHODS, c.method)),
      field('교육 시간', input('hours', { type: 'number', min: '0.5', step: '0.5', value: c.hours ?? '', required: true })),
      field('법정 의무교육', h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'mandatory', checked: c.mandatory }), '매년 이수 점검')),
      field('연간 필요 시간', input('requiredHours', { type: 'number', min: '0', step: '0.5', value: c.requiredHours || '' }), '의무교육만'),
      course ? field('사용', h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'active', checked: c.active }), '사용 중')) : null),
    h('div', { class: 'two-col' },
      h('div', { class: 'course-period' },
        field('교육 시작일', input('startDate', { type: 'date', value: c.startDate ?? '' })),
        field('교육 종료일', input('endDate', { type: 'date', value: c.endDate ?? '' })),
        h('p', { class: 'muted' }, '비워 두어도 됩니다. 기간 안에는 「진행 중」으로 나옵니다.')),
      field('대상 부서', deptChecks(state, c.targetDeptIds), '아무것도 고르지 않으면 전체 직원'),
      competencyChecks(state, competencyIdsOf(c))),
    h('div', { class: 'actions' },
      course ? button('취소', closeEdit) : null,
      h('button', { type: 'submit', class: 'btn btn-primary' }, course ? '저장' : '등록')))
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const data = readForm(form)
    const done = course
      ? runAction(store, (s, ctx) => updateCourse(s, course.id, data, ctx), '저장했습니다.')
      : runAction(store, (s, ctx) => addCourse(s, data, ctx), (created) => `「${created.title}」을 등록했습니다.`)
    if (done && course) closeEdit()
    if (done && !course) onAdded()
  })
  return form
}

const targetText = (state, course) => (course.targetDeptIds.length === 0
  ? '전체'
  : course.targetDeptIds.map((id) => state.departments.find((d) => d.id === id)?.name).join(', '))

// 등록 양식은 접어 두고, 수료증 화면에서 과정명이 넘어왔을 때만 펼친다
const addPanel = (state, store, preset, onAdded) => {
  const fold = foldPanel({ id: 'course-add', label: '과정 등록' }, courseForm(state, store, null, preset, onAdded))
  if (preset.title) fold.panel.open = true
  return fold
}

const editPanel = (state, store, course) =>
  h('section', { class: 'panel course-edit' }, h('h2', {}, `「${course.title}」 수정`), courseForm(state, store, course))

const startEdit = (state, store, course) => {
  document.getElementById('course-add').open = false
  editing.set({ id: course.id })
  const slot = clear(document.getElementById(EDIT_SLOT))
  slot.append(editPanel(state, store, course))
  rememberBases(slot)
  slot.scrollIntoView({ block: 'center' })
  slot.querySelector('input[name=title]').focus({ preventScroll: true })
}

const competencyNames = (state, course) =>
  competencyIdsOf(course).map((id) => state.competencies.find((k) => k.id === id)?.name).filter(Boolean)
    .map((name, i, all) => [h('span', { class: 'nowrap' }, i < all.length - 1 ? `${name},` : name), ' '])

const courseTable = (state, store, rows, today) => table([
  { label: '과정명', render: ({ course: c, ongoing }) => h('div', { class: 'course-name' }, c.title, c.active ? null : [' ', badge('사용 중지', 'muted')], ongoing ? [' ', badge('진행 중', 'ok')] : null) },
  { label: '분류', render: ({ course: c }) => (c.mandatory ? badge(c.category, 'warn') : c.category) },
  { label: '방식', render: ({ course: c }) => c.method },
  { label: '시간', class: 'num', render: ({ course: c }) => c.hours },
  { label: '의무', render: ({ course: c }) => (c.mandatory ? `연 ${c.requiredHours}시간` : '') },
  { label: '교육 기간', class: 'course-dates', render: ({ course: c }) => periodText(c, today) },
  { label: '올해 이수', class: 'num', render: ({ done, targets }) => (targets === null ? `${done}명` : h('span', { class: done < targets ? 'warn-text' : '' }, `${done}/${targets}명`)) },
  { label: '대상', class: 'course-target', render: ({ course: c }) => targetText(state, c) },
  { label: '키우는 역량', class: 'course-skills', render: ({ course: c }) => competencyNames(state, c) },
  { label: '', render: ({ course: c }) => button('수정', () => startEdit(state, store, c), 'btn-small') },
], rows, state.courses.length ? '해당하는 과정이 없습니다.' : '등록된 과정이 없습니다.')

// 화면 전체를 다시 그리면 등록·수정하던 내용이 흔들리므로 카드와 목록만 바꾼다
const showFocus = (store, today, focus) => {
  view.set({ focus })
  document.getElementById(LIST_AREA)?.replaceWith(listArea(store.getState(), store, today))
}

// 누른 카드에 해당하는 과정만 보인다. 다시 누르면 전체로 돌아간다
const cardRow = (state, store, today) => {
  const { focus } = view.get()
  const { active, ongoing, unfinished, unlinked } = courseCards(state, today)
  const card = (key, label, count, extra = {}) => statButton({ label, value: `${count}개`, ...extra, pressed: focus === key, dataset: { card: key }, onClick: () => {
    showFocus(store, today, focus === key ? '' : key)
    document.querySelector(`[data-card=${key}]`)?.focus({ preventScroll: true })
  } })
  return h('div', { class: 'stats' },
    card('active', '사용 중인 과정', active.count, { note: `의무 ${active.mandatory}개` }),
    card('ongoing', '현재 진행 중인 과정', ongoing.count, { note: ongoing.endingThisWeek ? `이번 주 종료 ${ongoing.endingThisWeek}개` : '' }),
    card('unfinished', '이수가 덜 끝난 의무교육', unfinished.count, { note: `의무 ${unfinished.mandatory}개 중`, tone: unfinished.count ? 'warn' : '' }),
    card('unlinked', '역량이 연결되지 않은 과정', unlinked.count))
}

const listArea = (state, store, today) => {
  const rows = courseRows(state, today, view.get().focus)
  return h('div', { id: LIST_AREA }, cardRow(state, store, today),
    h('section', { class: 'panel course-list' },
      h('div', { class: 'panel-tools' }, h('div', { class: 'title-count' }, h('h2', {}, '과정 목록'), h('span', { class: 'muted' }, `${rows.length}개`))),
      courseTable(state, store, rows, today)))
}

export const renderCourses = ({ store, state, params, today }) => {
  const preset = params.title && !state.courses.some((c) => c.title === params.title) ? { title: params.title.slice(0, 60), hours: params.hours, method: '외부' } : {}
  const current = state.courses.find((c) => c.id === editing.get().id)
  const add = addPanel(state, store, preset, () => showFocus(store, today, ''))
  return h('div', { class: 'compact' },
    pageHeader('교육과정', '법정 의무교육의 종류와 시간은 회사 규모·업종에 따라 다르므로, 노무·안전 담당자가 확인한 값으로 등록합니다.', add.toggle),
    add.panel,
    h('div', { id: EDIT_SLOT }, current ? editPanel(state, store, current) : null),
    listArea(state, store, today))
}
