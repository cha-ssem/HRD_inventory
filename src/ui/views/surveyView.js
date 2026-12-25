// 설문: 왼쪽에서 교육 만족도조사를 구글 폼으로 만들고, 오른쪽에서 링크·결과·마감을 다룬다
import { periodText } from '../../domain/courseStatus.js'
import { addDays } from '../../domain/dates.js'
import {
  addQuestion, addSurvey, DEFAULT_QUESTIONS, QUESTION_TYPES, surveyCourses, surveyDraft,
} from '../../domain/surveys.js'
import { button, createViewState, field, input, section, select } from '../components.js'
import { h } from '../dom.js'
import { runAction, toast } from '../feedback.js'
import { surveyPanel } from './surveyList.js'

const PERIOD_DAYS = 7
// off: 체크를 푼 문항. dueDate가 비어 있으면 일주일 뒤. requestId: 응답이 늦어 다시 눌러도 폼이 두 개 생기지 않게 하는 번호
const EMPTY = { courseId: '', dueDate: '', questions: DEFAULT_QUESTIONS, off: [], newText: '', newType: 'scale', requestId: '', busy: false }
const view = createViewState(EMPTY)

// 내용이 바뀌면 새 요청으로 본다
const change = (patch) => view.set({ ...patch, requestId: '' })
const dueDateOf = (today) => view.get().dueDate || addDays(today, PERIOD_DAYS)
const onSurveyPage = () => window.location.hash.startsWith('#/survey')

const create = async ({ store, sync, today, rerender }) => {
  const { courseId, questions, off } = view.get()
  const draft = surveyDraft(store.getState(), { courseId, dueDate: dueDateOf(today), questions: questions.filter((q) => !off.includes(q.id)) }, today)
  if (!draft.ok) return toast(draft.error, 'error')
  const requestId = view.get().requestId || store.ctx.newId()
  view.set({ requestId, busy: true })
  rerender()
  const { title, description, questions: items } = draft.value
  const form = await sync.createSurvey({ requestId, title, description, questions: items })
  view.set({ busy: false })
  if (!form.ok) toast(form.error, 'error')
  else if (runAction(store, (s, ctx) => addSurvey(s, requestId, draft.value, form, ctx), '구글 폼을 만들었습니다. [링크 복사]를 눌러 보내세요.')) view.set(EMPTY)
  // 기다리는 사이 다른 화면으로 갔으면 그 화면을 다시 그리지 않는다
  return onSurveyPage() ? rerender() : undefined
}

const questionRow = (question) => h('label', { class: 'check' },
  h('input', {
    type: 'checkbox', name: 'surveyQuestion', value: question.id, checked: !view.get().off.includes(question.id),
    onChange: (event) => change({ off: event.target.checked ? view.get().off.filter((id) => id !== question.id) : [...view.get().off, question.id] }),
  }),
  h('span', {}, question.text, h('span', { class: 'muted' }, question.type === 'scale' ? ' · 5점' : ' · 의견')))

const addRow = ({ store, rerender }) => {
  const add = () => {
    const { questions, newType, newText } = view.get()
    const result = addQuestion(questions, { type: newType, text: newText }, store.ctx.newId())
    if (!result.ok) return toast(result.error, 'error')
    change({ questions: result.value, newText: '' })
    return rerender()
  }
  const text = input('newText', { value: view.get().newText, maxlength: 60, placeholder: '문항 직접 추가', 'aria-label': '추가할 문항', onInput: (event) => view.set({ newText: event.target.value }) })
  text.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return
    event.preventDefault()
    add()
  })
  return h('div', { class: 'survey-add' }, text,
    select('newType', QUESTION_TYPES, view.get().newType, { 'aria-label': '추가할 문항 종류', onChange: (event) => view.set({ newType: event.target.value }) }),
    button('추가', add, 'btn-small'))
}

const formPanel = (context) => {
  const { state, sync, today } = context
  const { courseId, questions, busy } = view.get()
  const connected = sync.getStatus().connected
  const courses = surveyCourses(state).map((c) => [c.id, c.endDate ? `${c.title} (${periodText(c, today)})` : c.title])
  return section('만족도조사 만들기',
    field('교육과정', select('courseId', [['', '선택'], ...courses], courseId, { 'aria-label': '교육과정', onChange: (event) => change({ courseId: event.target.value }) })),
    field('응답 마감일', input('dueDate', { type: 'date', value: dueDateOf(today), min: today, onInput: (event) => change({ dueDate: event.target.value }) })),
    h('fieldset', { class: 'survey-questions' }, h('legend', {}, '문항 (필요 없는 것은 체크를 풀어 주세요)'), questions.map(questionRow), addRow(context)),
    h('p', { class: 'muted survey-note' }, '이름과 이메일은 받지 않습니다. 링크를 아는 사람은 누구나 답할 수 있습니다.'),
    connected ? null : h('p', { class: 'warn-text' }, '구글 시트를 연결해야 만들 수 있습니다. ', h('a', { href: '#/settings' }, '시트 연결하기')),
    h('div', { class: 'actions' }, button(busy ? '만드는 중…' : '구글 폼 만들기', () => create(context), 'btn-primary', { disabled: busy || !connected })))
}

export const renderSurvey = (context) => h('div', { class: 'compact' },
  h('div', { class: 'page-head' }, h('h1', {}, '설문')),
  h('div', { class: 'survey-layout' }, formPanel(context), surveyPanel(context)))
