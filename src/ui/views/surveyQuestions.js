// 만족도조사 문항 칸: 체크, 고치기, 더하기, 우리 회사 기본 문항으로 저장
import {
  addQuestion, defaultQuestions, editQuestion, hasOwnQuestions, QUESTION_TYPES, resetDefaultQuestions, saveDefaultQuestions,
} from '../../domain/surveys.js'
import { button, input, select } from '../components.js'
import { h } from '../dom.js'
import { confirmDialog, runAction, toast } from '../feedback.js'

// questions가 null이면 기본 문항 그대로. off: 체크를 푼 문항. editId: 고치는 중인 문항
export const NO_QUESTION_CHANGES = { questions: null, off: [], newText: '', newType: 'scale', editId: '', editText: '', editType: 'scale' }
const NO_EDIT = { editId: '', editText: '', editType: 'scale' }

const questionsOf = (state, view) => view.get().questions ?? defaultQuestions(state)
export const checkedQuestions = (state, view) => questionsOf(state, view).filter((q) => !view.get().off.includes(q.id))

// 고치던 문항이 있으면 반영한다. 반영할 수 없으면 이유를 알리고 false
export const applyOpenEdit = (state, view, change) => {
  const { editId, editText, editType } = view.get()
  const questions = questionsOf(state, view)
  if (!editId || !questions.some((q) => q.id === editId)) return true
  const result = editQuestion(questions, editId, { type: editType, text: editText })
  if (!result.ok) {
    toast(result.error, 'error')
    return false
  }
  change({ questions: result.value, ...NO_EDIT })
  return true
}

// 한글을 조합하는 중의 Enter는 글자를 끝내는 것이라 넘긴다
const onKeys = (el, actions) => el.addEventListener('keydown', (event) => {
  if (event.isComposing || !actions[event.key]) return
  event.preventDefault()
  actions[event.key]()
})

const typeSelect = (name, value, label, onChange) => select(name, QUESTION_TYPES, value, { 'aria-label': label, onChange: (event) => onChange(event.target.value) })
const focusEditButton = (id) => document.querySelector(`[data-question-edit="${CSS.escape(id)}"]`)?.focus()

const editRow = ({ state, rerender }, view, change, question) => {
  const close = () => {
    rerender()
    focusEditButton(question.id)
  }
  const confirm = () => applyOpenEdit(state, view, change) && close()
  const cancel = () => {
    view.set(NO_EDIT)
    close()
  }
  const text = input('editText', { value: view.get().editText, maxlength: 60, 'aria-label': '문항 고치기', onInput: (event) => view.set({ editText: event.target.value }) })
  onKeys(text, { Enter: confirm, Escape: cancel })
  return h('div', { class: 'survey-edit' }, text,
    typeSelect('editType', view.get().editType, '고칠 문항 종류', (editType) => view.set({ editType })),
    button('확인', confirm, 'btn-small btn-primary'), button('취소', cancel, 'btn-small'))
}

const questionRow = (context, view, change, question) => {
  const { off, editId } = view.get()
  if (editId === question.id) return editRow(context, view, change, question)
  const startEdit = () => {
    // 다른 문항을 고치던 중이면 그것부터 반영한다
    if (!applyOpenEdit(context.state, view, change)) return
    view.set({ editId: question.id, editText: question.text, editType: question.type })
    context.rerender()
    document.querySelector('.survey-edit input')?.focus()
  }
  const toggle = (event) => change({ off: event.target.checked ? view.get().off.filter((id) => id !== question.id) : [...view.get().off, question.id] })
  return h('div', { class: 'survey-question' },
    h('label', { class: 'check' },
      h('input', { type: 'checkbox', name: 'surveyQuestion', value: question.id, checked: !off.includes(question.id), onChange: toggle }),
      h('span', {}, question.text, h('span', { class: 'muted' }, question.type === 'scale' ? ' · 5점' : ' · 의견'))),
    button('수정', startEdit, 'survey-edit-button', { 'aria-label': `「${question.text}」 수정`, 'data-question-edit': question.id }))
}

const addRow = ({ state, store, rerender }, view, change) => {
  const add = () => {
    const { newType, newText } = view.get()
    if (!applyOpenEdit(state, view, change)) return
    const result = addQuestion(questionsOf(state, view), { type: newType, text: newText }, store.ctx.newId())
    if (!result.ok) return toast(result.error, 'error')
    change({ questions: result.value, newText: '' })
    return rerender()
  }
  const text = input('newText', { value: view.get().newText, maxlength: 60, placeholder: '문항 직접 추가', 'aria-label': '추가할 문항', onInput: (event) => view.set({ newText: event.target.value }) })
  onKeys(text, { Enter: add })
  return h('div', { class: 'survey-add' }, text, typeSelect('newType', view.get().newType, '추가할 문항 종류', (newType) => view.set({ newType })), button('추가', add, 'btn-small'))
}

const defaultButtons = ({ state, store, rerender }, view, change) => {
  const save = () => {
    if (!applyOpenEdit(state, view, change)) return
    const questions = checkedQuestions(state, view)
    if (!runAction(store, (s, ctx) => saveDefaultQuestions(s, questions, ctx), `체크한 문항 ${questions.length}개를 기본 문항으로 저장했습니다.`)) return
    change({ questions: null, off: [] })
    rerender()
  }
  const reset = async () => {
    const saved = hasOwnQuestions(state)
    if (saved && !(await confirmDialog('저장한 기본 문항을 버리고 프로그램이 처음 제공한 문항 6개로 되돌릴까요? 이미 만든 설문은 바뀌지 않습니다.', '되돌리기'))) return
    if (saved && !runAction(store, resetDefaultQuestions, '처음 문항으로 되돌렸습니다.')) return
    change({ questions: null, off: [], ...NO_EDIT })
    rerender()
  }
  return h('div', { class: 'survey-defaults' }, button('기본 문항으로 저장', save, 'btn-small'), button('처음 문항으로', reset, 'btn-small'),
    h('span', { class: 'muted' }, '5점 문항을 자주 바꾸면 과정끼리 견주기 어렵습니다.'))
}

export const questionFields = (context, view, change) => h('fieldset', { class: 'survey-questions' },
  h('legend', {}, '문항 (필요 없는 것은 체크를 풀어 주세요)'),
  questionsOf(context.state, view).map((question) => questionRow(context, view, change, question)),
  addRow(context, view, change), defaultButtons(context, view, change))
