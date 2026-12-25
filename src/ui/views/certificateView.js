// 교육 이력 → 수료증으로 기록 (Step 2-4): 직원 고르기 → 사진 가리기 → AI가 읽기 → 사람이 확인하고 기록
import { dateWarning, exactCourse, matchCourses, photoProblem, toDraft } from '../../domain/certificate.js'
import { isEmployed } from '../../domain/employees.js'
import { recordEnrollments } from '../../domain/enrollments.js'
import { button, createViewState, field, input, section, select } from '../components.js'
import { clear, h, readForm } from '../dom.js'
import { runAction, toast } from '../feedback.js'
import { loadPhoto, maskCanvas, maskedJpeg } from '../photoMask.js'

// 시트에서 기록을 받으면 화면이 다시 그려지므로, 사진과 고치던 값은 여기에 기억한다. 브라우저 저장소에는 넣지 않는다.
const EMPTY = { employeeId: '', photo: null, masks: [], confirmed: false, requestId: '', status: 'idle', error: '', draft: null, courseId: '' }
const view = createViewState(EMPTY)
const EMPTY_DRAFT = { title: '', date: '', hours: '', missing: [] }

// 사진이나 가린 칸이 바뀌면 새 요청으로 보고, 가렸는지 확인도 다시 받는다
const photoChanged = (changes, ctx) => ({ ...changes, requestId: ctx.newId(), confirmed: false, status: 'idle', error: '' })

const pickPhoto = async (file, store, draw) => {
  const problem = photoProblem(file)
  if (problem) return toast(problem, 'error')
  try {
    const photo = await loadPhoto(file)
    view.set({ ...photoChanged({ photo, masks: [] }, store.ctx), draft: null, courseId: '' })
    return draw()
  } catch {
    return toast('사진을 열지 못했습니다. 다른 JPG·PNG 사진으로 다시 시도해 주세요.', 'error')
  }
}

const read = async ({ store, sync, draw }) => {
  const { photo, masks, requestId } = view.get()
  view.set({ status: 'reading', error: '' })
  draw()
  const result = await sync.readCertificate({ requestId, image: maskedJpeg(photo, masks) })
  // 기다리는 사이 사진을 바꾸거나 처음부터 다시 했으면 늦게 온 결과는 버린다
  if (view.get().requestId !== requestId) return
  if (result.ok) {
    const draft = toDraft(result.reading)
    view.set({ status: 'done', draft, courseId: exactCourse(store.getState().courses, draft.title)?.id ?? '' })
    toast(`수료증을 읽었습니다. 원본과 비교해 주세요. (오늘 ${result.used}/${result.limit}장)`)
  } else {
    view.set({ status: 'failed', error: result.error ?? '수료증을 읽지 못했습니다.', draft: view.get().draft ?? EMPTY_DRAFT })
  }
  draw()
}

const pickPanel = ({ state, store, draw }) => {
  const { employeeId, status } = view.get()
  const people = state.employees.filter(isEmployed).map((e) => [e.id, `${e.name} (${e.empNo})`])
  return section('1. 직원과 사진 고르기', h('div', { class: 'grid' },
    field('직원', select('employeeId', [['', '선택'], ...people], employeeId, {
      disabled: status === 'reading', onChange: (event) => { view.set({ employeeId: event.target.value }); draw() },
    })),
    field('수료증 사진', input('photo', {
      type: 'file', accept: 'image/jpeg,image/png', disabled: !employeeId || status === 'reading',
      onChange: (event) => pickPhoto(event.target.files[0], store, draw),
    }), 'JPG·PNG. PDF는 화면을 캡처해 올려 주세요.')))
}

const maskPanel = (context) => {
  const { store, draw } = context
  const { photo, masks, confirmed, status, error } = view.get()
  const reading = status === 'reading'
  const locked = reading || status === 'done'
  const setMasks = (next) => { view.set(photoChanged({ masks: next }, store.ctx)); draw() }
  return section('2. 개인정보 가리기',
    h('p', { class: 'muted' }, '이름, 생년월일, 사진, 수료 번호 위를 끌어서 검은 칸으로 가려 주세요. 가린 사진만 Anthropic의 AI(Claude)로 보내고, Anthropic은 받은 내용을 30일 동안 보관합니다.'),
    maskCanvas(photo, masks, { locked, onAdd: (mask) => setMasks([...masks, mask]) }),
    h('div', { class: 'actions mask-tools' },
      button('마지막 칸 지우기', () => setMasks(masks.slice(0, -1)), 'btn-small', { disabled: locked || !masks.length }),
      button('모두 지우기', () => setMasks([]), 'btn-small', { disabled: locked || !masks.length })),
    error ? h('p', { class: 'choice', role: 'alert' }, error) : null,
    status === 'done' ? null : h('div', { class: 'actions' },
      h('label', { class: 'check' }, h('input', {
        type: 'checkbox', checked: confirmed, disabled: reading, onChange: (event) => { view.set({ confirmed: event.target.checked }); draw() },
      }), '개인정보를 모두 가렸습니다'),
      button(reading ? '읽는 중…' : status === 'failed' ? '다시 읽기' : '읽기', () => read(context), 'btn-primary', { disabled: !confirmed || reading })))
}

const courseField = (state, draft, courseId) => {
  const similar = matchCourses(state.courses, draft.title)
  const others = state.courses.filter((c) => c.active && !similar.includes(c))
  const label = (c) => `${c.title} (${c.hours}시간)`
  const options = [['', '선택'], ...similar.map((c) => [c.id, `비슷함: ${label(c)}`]), ...others.map((c) => [c.id, label(c)])]
  return field('교육과정', select('courseId', options, courseId, { required: true, onChange: (event) => view.set({ courseId: event.target.value }) }))
}

const save = (store, data, draw) => {
  const entry = { ...data, employeeIds: [view.get().employeeId], completed: true, note: '수료증 확인' }
  if (!runAction(store, (s, ctx) => recordEnrollments(s, entry, ctx), '수료증 교육을 기록했습니다.')) return
  view.set(EMPTY)
  draw()
}

const confirmPanel = ({ state, store, today, draw }) => {
  const { draft, courseId } = view.get()
  const warning = h('p', { class: 'field-warning' }, dateWarning(draft.date, today))
  const keep = (name) => (event) => {
    view.set({ draft: { ...view.get().draft, [name]: event.target.value } })
    if (name === 'date') warning.textContent = dateWarning(event.target.value, today)
  }
  const form = h('form', { class: 'form', 'aria-label': '읽은 내용 확인' },
    h('p', { class: 'muted' }, 'AI가 잘못 읽을 수 있습니다. 사진과 비교해 고친 뒤 [기록]을 누르세요. 누르기 전에는 저장되지 않습니다.'),
    draft.title ? h('p', {}, '수료증의 과정명: ', h('strong', {}, draft.title), ' ',
      h('a', { href: `#/courses?${new URLSearchParams({ title: draft.title, hours: draft.hours })}` }, '새 과정으로 등록')) : null,
    draft.missing.length ? h('p', { class: 'field-warning' }, `읽지 못한 항목: ${draft.missing.join(', ')}`) : null,
    courseField(state, draft, courseId),
    field('교육일', input('date', { type: 'date', value: draft.date, required: true, onInput: keep('date') }), '교육 기간이면 마지막 날'),
    warning,
    field('이수 시간', input('hours', { type: 'number', min: '0', step: '0.5', value: draft.hours, onInput: keep('hours') }), '비우면 과정 시간'),
    h('div', { class: 'actions' }, h('button', { type: 'submit', class: 'btn btn-primary' }, '기록')))
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    save(store, readForm(form), draw)
  })
  return section('3. 읽은 내용 확인', form)
}

const panels = (context) => {
  const { photo, draft, status } = view.get()
  if (!photo) return [pickPanel(context)]
  const showForm = draft && status !== 'reading'
  return [
    pickPanel(context),
    h('div', { class: showForm ? 'two-col' : '' }, maskPanel(context), showForm ? confirmPanel(context) : null),
    h('div', { class: 'actions' }, button('처음부터 다시', () => { view.set(EMPTY); context.draw() })),
  ]
}

export const certificatePanel = ({ store, sync, today }) => {
  if (!sync?.getStatus().connected) {
    return section('수료증으로 기록', h('p', { class: 'muted' }, '수료증 읽기는 구글 시트를 연결해야 쓸 수 있습니다. ', h('a', { href: '#/settings' }, '설정에서 연결하기')))
  }
  const host = h('div', {})
  const draw = () => {
    current.draw = draw
    clear(host).append(...panels({ store, sync, today, state: store.getState(), draw: () => current.draw() }))
  }
  draw()
  return host
}

// 읽는 동안 화면이 다시 그려져도, 늦게 온 결과는 지금 보이는 화면에 그린다
const current = { draw: () => {} }
