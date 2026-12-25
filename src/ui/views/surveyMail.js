// 만족도조사 메일 보내기: 왼쪽에서 받을 사람을 고르고, 오른쪽에서 보낼 글을 미리 본다
import { departmentName } from '../../domain/organization.js'
import { mailTargets, mailText, recordMailSent } from '../../domain/surveyMail.js'
import { sendSurveyMails } from '../../sync/surveyMail.js'
import { button, createViewState, select } from '../components.js'
import { h } from '../dom.js'
import { confirmDialog, runAction, toast } from '../feedback.js'

// picks: 처음 체크와 다르게 고른 것, personal: 개인메일로 보낼 직원. requestId: 응답이 끊겨 다시 눌러도 두 번 보내지 않게 하는 번호
const EMPTY = { surveyId: '', picks: {}, personal: {}, requestId: '', busy: false, quota: null }
const view = createViewState(EMPTY)
const onSurveyPage = () => window.location.hash.startsWith('#/survey')
const redraw = (rerender) => (onSurveyPage() ? rerender() : undefined)

const addressOf = ({ employee }) => (view.get().personal[employee.id] ? employee.personalEmail : employee.companyEmail) ?? ''
const isPicked = (target) => Boolean(addressOf(target)) && (view.get().picks[target.employee.id] ?? target.picked)
const pickedOf = (targets) => targets.filter(isPicked)

export const openMail = async ({ sync, rerender }, survey) => {
  view.set({ ...EMPTY, surveyId: survey.id })
  rerender()
  const quota = await sync.mailQuota()
  if (view.get().surveyId !== survey.id) return
  view.set({ quota })
  redraw(rerender)
}

const confirmText = (picked) => {
  const personal = picked.filter((t) => view.get().personal[t.employee.id]).length
  const again = picked.filter((t) => t.sentOn).length
  return `${picked.length}명에게 설문 메일을 보낼까요?${personal ? ` 이 중 ${personal}명은 개인메일로 보냅니다.` : ''}${again ? ` 이미 메일을 받은 ${again}명에게는 한 번 더 갑니다.` : ''} 보낸 메일은 취소할 수 없습니다.`
}

const report = (state, result) => {
  if (result.sent) toast(`메일 ${result.sent}통을 보냈습니다.`)
  if (!result.ok) toast(result.error, 'error')
  const nameOf = (id) => state.employees.find((e) => e.id === id)?.name ?? ''
  result.failed.slice(0, 5).forEach(({ employeeId, reason }) => toast(`${nameOf(employeeId)} 님: ${reason}`, 'error'))
  if (result.failed.length > 5) toast(`그 밖에 ${result.failed.length - 5}명에게도 보내지 못했습니다.`, 'error')
}

const send = async ({ store, sync, today, rerender }, survey) => {
  const picked = pickedOf(mailTargets(store.getState(), survey))
  if (!picked.length) return toast('받을 사람을 한 명 이상 체크해 주세요.', 'error')
  if (!(await confirmDialog(confirmText(picked), '메일 보내기'))) return undefined
  const requestId = view.get().requestId || store.ctx.newId()
  const recipients = picked.map(({ employee }) => ({ employeeId: employee.id, to: view.get().personal[employee.id] ? 'personal' : 'company' }))
  view.set({ busy: true, requestId })
  rerender()
  const result = await sendSurveyMails(sync, { surveyId: survey.id, requestId, recipients }, (ids) => {
    runAction(store, (s, ctx) => recordMailSent(s, survey.id, ids, today, ctx))
    view.set({ picks: { ...view.get().picks, ...Object.fromEntries(ids.map((id) => [id, false])) } })
  })
  view.set({ busy: false, ...(result.ok ? { requestId: '', quota: { ok: true, remaining: result.remaining } } : {}) })
  report(store.getState(), result)
  return redraw(rerender)
}

const addressField = (target, refresh) => {
  const { id, companyEmail, personalEmail, name } = target.employee
  if (!personalEmail) return companyEmail ? h('span', { class: 'mail-address' }, companyEmail) : h('a', { href: `#/employee?id=${id}` }, '회사메일 넣기')
  const change = (event) => {
    view.set({ personal: { ...view.get().personal, [id]: event.target.value === 'personal' } })
    refresh()
  }
  const options = [...(companyEmail ? [['company', companyEmail]] : [['company', '회사메일 없음']]), ['personal', `개인 ${personalEmail}`]]
  return select('mailTo', options, view.get().personal[id] ? 'personal' : 'company', { 'aria-label': `${name} 받을 주소`, onChange: change })
}

const targetRow = (state, target, refresh) => {
  const { employee, date, sentOn } = target
  const box = h('input', { type: 'checkbox', name: 'mailTarget', value: employee.id, checked: isPicked(target), disabled: !addressOf(target) })
  box.addEventListener('change', () => {
    view.set({ picks: { ...view.get().picks, [employee.id]: box.checked } })
    refresh()
  })
  const sync = () => {
    box.disabled = !addressOf(target)
    box.checked = isPicked(target)
    refresh()
  }
  const notes = [departmentName(state, employee.deptId), employee.status === '휴직' ? '휴직' : '', `${date} 수강`].filter(Boolean).join(' · ')
  return h('li', {}, h('label', { class: 'check' }, box, h('span', {}, employee.name, h('span', { class: 'muted' }, ` ${notes}`), sentOn ? h('strong', { class: 'mail-sent' }, ` ${sentOn} 보냄`) : null)),
    addressField(target, sync))
}

const quotaNote = (quota) => {
  if (!quota) return h('p', { class: 'muted' }, '보낼 수 있는 수를 확인하는 중입니다…')
  return quota.ok ? h('p', { class: 'muted' }, `오늘 더 보낼 수 있는 메일: ${quota.remaining}통`) : h('p', { class: 'warn-text' }, quota.error)
}

const targetList = (context, targets, refresh) => {
  const pickAll = (value) => () => {
    view.set({ picks: Object.fromEntries(targets.map((t) => [t.employee.id, value])) })
    context.rerender()
  }
  return h('div', {},
    h('div', { class: 'panel-tools' }, h('h3', {}, '받을 사람'), h('div', { class: 'row-actions' }, button('모두 체크', pickAll(true), 'btn-small'), button('모두 풀기', pickAll(false), 'btn-small'))),
    h('ul', { class: 'mail-targets', 'aria-label': '받을 사람' }, targets.map((target) => targetRow(context.state, target, refresh))))
}

const previewBox = (survey, name) => {
  const { subject, body } = mailText(survey, name)
  return h('section', { 'aria-label': '메일 미리보기' }, h('h3', {}, '보낼 글'), h('p', { class: 'mail-subject' }, subject), h('pre', { class: 'mail-body' }, body))
}

export const mailPanel = (context, survey, onClose) => {
  const { busy, quota } = view.get()
  const targets = mailTargets(context.state, survey)
  const submit = button('', () => send(context, survey), 'btn-primary', { disabled: busy || !quota?.ok })
  const refresh = () => { submit.textContent = busy ? '보내는 중…' : `${pickedOf(targets).length}명에게 메일 보내기` }
  refresh()
  return h('section', { class: 'panel survey-mail', 'aria-label': '메일 보내기' },
    h('div', { class: 'panel-tools' }, h('h2', {}, '메일 보내기'), button('닫기', onClose, 'btn-small', { disabled: busy })),
    targets.length
      ? h('div', { class: 'mail-layout' }, targetList(context, targets, refresh), previewBox(survey, targets[0].employee.name))
      : h('p', {}, '이 과정을 들은 재직자가 없습니다. ', h('a', { href: '#/training' }, '교육 이력'), '에서 수강 기록을 먼저 넣어 주세요.'),
    quotaNote(quota),
    targets.length ? h('div', { class: 'actions' }, submit) : null)
}
