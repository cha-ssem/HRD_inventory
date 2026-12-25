// 설정 → 다른 PC와 겹친 기록 (Step 2-3)
import { diffFields } from '../../sync/conflicts.js'
import { button, section } from '../components.js'
import { TABLE_LABELS, fieldLabel, recordTitle, valueText } from '../conflictText.js'
import { h } from '../dom.js'
import { confirmDialog, toast } from '../feedback.js'

const timeText = (iso) => new Date(iso).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })

const resolve = async (engine, conflict, choice) => {
  const question = choice === 'mine'
    ? '이 PC 내용으로 바꿀까요? 다른 PC에서 먼저 고친 내용은 사라지고, 다른 PC에도 이 내용이 반영됩니다.'
    : '시트 내용을 그대로 둘까요? 이 PC에서 고친 내용은 버립니다.'
  if (!(await confirmDialog(question, choice === 'mine' ? '이 PC 내용으로 바꾸기' : '시트 내용 그대로 두기'))) return
  const result = engine.resolveConflict(conflict.key, choice)
  if (result.ok) toast(choice === 'mine' ? '이 PC 내용으로 바꿨습니다. 곧 시트에 보냅니다.' : '시트 내용을 그대로 두었습니다.')
  else toast(result.error, 'error')
}

const diffTable = (state, conflict, current) => {
  const rows = diffFields(conflict.mine, current)
  if (!rows.length) return h('p', { class: 'muted' }, '보이는 항목은 같고, 고친 이력만 다릅니다.')
  return h('div', { class: 'table-wrap' }, h('table', { class: 'diff' },
    h('thead', {}, h('tr', {}, h('th', {}, '항목'), h('th', {}, '다른 PC (지금 시트)'), h('th', {}, '이 PC (보관)'))),
    h('tbody', {}, rows.map((row) => h('tr', {},
      h('th', { scope: 'row' }, fieldLabel(row.field)),
      h('td', {}, valueText(state, row.field, row.theirs)),
      h('td', { class: 'mine' }, valueText(state, row.field, row.mine)))))))
}

// 지금 화면의 기록(시트에서 받은 최신)과 비교한다. 없으면 보관한 시트 내용과 비교한다.
const currentOf = (state, conflict) => {
  if (conflict.table === 'settings') return { id: 'settings', ranks: state.ranks, annualLeaveRule: state.settings.annualLeaveRule, company: state.settings.company, logo: state.settings.logo, surveyQuestions: state.settings.surveyQuestions }
  return state[conflict.table]?.find((r) => r.id === conflict.id) ?? conflict.theirs
}

const conflictCard = (engine, state, conflict) => {
  const current = currentOf(state, conflict)
  const title = `${TABLE_LABELS[conflict.table] ?? conflict.table} · ${recordTitle(state, conflict.table, current)}`
  return h('article', { class: 'conflict', 'aria-label': title },
    h('h3', {}, title),
    h('p', { class: 'muted' }, `${timeText(conflict.at)}에 확인. 다른 PC에서 먼저 고쳐 시트에 올린 내용이 지금 보이는 내용입니다.`),
    diffTable(state, conflict, current),
    h('div', { class: 'actions wrap' },
      button('시트 내용 그대로 두기', () => resolve(engine, conflict, 'sheet')),
      button('이 PC 내용으로 바꾸기', () => resolve(engine, conflict, 'mine'), 'btn-primary')))
}

export const conflictPanel = (engine, state) => {
  const conflicts = engine?.getStatus().conflicts ?? []
  if (!conflicts.length) return null
  return h('div', { id: 'conflicts' }, section(`다른 PC와 겹친 기록 ${conflicts.length}건`,
    h('p', { class: 'muted' }, '마지막으로 맞춘 뒤 이 PC와 다른 PC가 같은 기록을 따로 고쳤습니다. 다른 PC 내용을 덮어쓰지 않고, 이 PC 내용은 여기에 보관했습니다. 기록마다 어느 쪽을 쓸지 골라 주세요.'),
    conflicts.map((conflict) => conflictCard(engine, state, conflict))))
}
