// 데이터가 바뀌어 화면을 다시 그려도 입력 중인 내용, 커서, 펼친 칸을 지킨다. 브라우저 저장소에는 남기지 않는다.
// 양식이 다른 대상(직원, 회차)을 가리키게 되면 값이 넘어가지 않도록 data-draft에 대상 번호를 적는다.
import { overwrittenElsewhere, pickDrafts } from './draftRules.js'

const bases = new WeakMap()
const session = { submitted: null, saving: null }

document.addEventListener('submit', (event) => { session.submitted = event.target }, true)
// 확인 창에서 취소한 양식을 저장한 것으로 잘못 보지 않게, 다른 곳을 누르면 잊는다
document.addEventListener('click', (event) => {
  if (!event.target.closest?.('dialog')) session.submitted = null
}, true)

// 저장하는 동안 다시 그리는 화면에서는 방금 저장한 양식을 비운다 (feedback.js의 runAction이 부른다)
export const whileSaving = (work) => {
  session.saving = session.submitted
  try {
    return work()
  } finally {
    session.saving = null
    session.submitted = null
  }
}

export const isSaving = () => Boolean(session.saving)

const isCheck = (el) => el.type === 'checkbox' || el.type === 'radio'
const read = (el) => (isCheck(el) ? el.checked : el.value)
const formKey = (form) => (form ? `${form.getAttribute('aria-label') ?? ''}|${form.dataset.draft ?? ''}` : '')
const controlKey = (el) => [formKey(el.form), el.name || el.getAttribute('aria-label') || '', isCheck(el) ? el.value : ''].join('|')

const formControls = (root) => [...root.querySelectorAll('form input[name], form select[name], form textarea[name]')]
  .filter((el) => el.type !== 'file')

const describe = (el) => ({
  form: formKey(el.form), key: controlKey(el), name: el.name, value: read(el), base: bases.get(el), keep: (el.form.dataset.keep ?? '').split(' '),
})

const captureFocus = (root) => {
  const el = document.activeElement
  if (!root.contains(el) || !el.matches('input, select, textarea')) return null
  return { key: controlKey(el), start: el.selectionStart, end: el.selectionEnd }
}

export const captureDrafts = (root, kind) => {
  const saved = kind === 'apply' ? session.saving : null
  return {
    drafts: pickDrafts(formControls(root).map(describe), saved ? formKey(saved) : null),
    // 방금 저장한 양식이 든 칸은 접고, 나머지는 펼친 채로 둔다
    open: [...root.querySelectorAll('details[open] > summary')].filter((el) => !el.parentElement.contains(saved)).map((el) => el.textContent),
    focus: captureFocus(root),
  }
}

// 저장하지 않은 입력이 있는지
export const hasUnsaved = (root) => pickDrafts(formControls(root).map(describe), null).length > 0

// 새로 그린 칸의 처음 값을 기억해 두어야 나중에 고친 칸을 알 수 있다
export const rememberBases = (root) => formControls(root).forEach((el) => bases.set(el, read(el)))

const restoreValue = (el, value) => {
  if (isCheck(el)) el.checked = value
  else el.value = value
  // 고르던 항목이 그 사이 없어졌으면 처음 값으로 둔다
  if (el.tagName === 'SELECT' && el.selectedIndex < 0) el.value = bases.get(el)
  if (el.dataset.notify) el.dispatchEvent(new Event('change'))
}

const restoreFocus = (root, focus) => {
  if (!focus) return
  const el = [...root.querySelectorAll('input, select, textarea')].find((item) => controlKey(item) === focus.key)
  if (!el) return
  el.focus({ preventScroll: true })
  // 날짜·숫자 칸은 커서 위치를 지원하지 않는다
  if (focus.start !== null && focus.start !== undefined) el.setSelectionRange(focus.start, focus.end)
}

// 돌려주는 값: 고치던 칸 중 저장된 값이 다른 곳에서 바뀐 것이 있으면 true
export const restoreDrafts = (root, { drafts, open, focus }) => {
  root.querySelectorAll('details > summary').forEach((el) => { if (open.includes(el.textContent)) el.parentElement.open = true })
  const byKey = new Map(formControls(root).map((el) => [controlKey(el), el]))
  const found = drafts.map((draft) => ({ draft, el: byKey.get(draft.key) })).filter(({ el }) => el && !el.disabled)
  const overwritten = found.some(({ draft, el }) => overwrittenElsewhere(draft, bases.get(el)))
  found.forEach(({ draft, el }) => restoreValue(el, draft.value))
  restoreFocus(root, focus)
  return overwritten
}
