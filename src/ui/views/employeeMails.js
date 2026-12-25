// 직원 관리 → 메일 한꺼번에 넣기: 명단 내려받기, 파일 올리기, 미리보기, 저장
import { toCsv } from '../../domain/csv.js'
import { emailCsvRows, planEmails, saveEmails } from '../../domain/emailImport.js'
import { badge, button, createViewState, table } from '../components.js'
import { csvFileInput } from '../csvFile.js'
import { clear, downloadText, h } from '../dom.js'
import { runAction, toast } from '../feedback.js'
import { foldPanel } from '../foldPanel.js'

// text: 올린 파일의 내용. 저장하거나 취소하면 비운다
const view = createViewState({ text: '' })

const changeCell = (key) => ({ before, after }) => {
  if (before[key] === after[key]) return h('span', { class: 'muted' }, after[key] || '-')
  return before[key] ? h('span', {}, h('s', { class: 'muted' }, before[key]), ` → ${after[key]}`) : after[key]
}

const columns = [
  { label: '사번', render: (c) => c.empNo },
  { label: '이름', render: (c) => c.name },
  { label: '구분', render: ({ before, after }) => (['companyEmail', 'personalEmail'].some((key) => before[key] && before[key] !== after[key]) ? badge('바뀜', 'warn') : badge('새로 넣음', 'ok')) },
  { label: '회사메일', render: changeCell('companyEmail') },
  { label: '개인메일', render: changeCell('personalEmail') },
]

// redraw: 이 미리보기 자리만 다시 그린다. 화면 전체를 다시 그리면 펼친 칸이 접히고 옆 양식의 입력이 지워진다
const preview = (store, redraw) => {
  const { text } = view.get()
  if (!text) return null
  const plan = planEmails(store.getState(), text)
  const close = () => {
    view.set({ text: '' })
    redraw()
  }
  if (!plan.ok) return h('div', { class: 'mail-preview' }, h('p', { class: 'warn-text' }, plan.error), button('닫기', close, 'btn-small'))
  const { changes, same, errors } = plan.value
  const save = () => {
    view.set({ text: '' })
    if (runAction(store, (s, ctx) => saveEmails(s, text, changes, ctx), (count) => `${count}명의 메일을 저장했습니다.`)) return
    view.set({ text })
    redraw()
  }
  return h('section', { class: 'mail-preview', 'aria-label': '메일 미리보기' },
    h('p', {}, h('strong', {}, `저장할 사람 ${changes.length}명`), ` · 그대로인 사람 ${same}명 · 넣을 수 없는 줄 ${errors.length}개`),
    errors.length ? h('ul', { class: 'warn-text mail-errors', 'aria-label': '넣을 수 없는 줄' }, errors.map((message) => h('li', {}, message))) : null,
    changes.length ? table(columns, changes) : null,
    h('div', { class: 'actions' }, button(`${changes.length}명 저장`, save, 'btn-primary', { disabled: !changes.length }), button('취소', close)))
}

export const employeeMailPanel = (store) => {
  const box = h('div', {})
  const redraw = () => clear(box).append(preview(store, redraw) ?? '')
  redraw()
  const download = () => {
    downloadText('직원_메일_명단.csv', toCsv(emailCsvRows(store.getState())), 'text/csv;charset=utf-8')
    toast('명단에는 이름과 메일이 들어 있습니다. 다 쓴 뒤에는 파일을 지워 주세요.')
  }
  const file = csvFileInput('메일 CSV 파일', (text) => {
    view.set({ text })
    redraw()
  })
  const fold = foldPanel({ id: 'employee-mails', label: '메일 한꺼번에 넣기' },
    h('p', { class: 'muted' }, '명단을 내려받아 메일을 채운 뒤 올립니다. 빈칸은 그대로 두고, 메일 말고 다른 정보는 바꾸지 않습니다. 다 쓴 파일은 지워 주세요.'),
    h('div', { class: 'actions' }, button('명단 내려받기', download), file), box)
  // 저장하지 않은 파일이 있으면 다른 화면에 다녀와도 펼쳐 둔다
  fold.panel.open = Boolean(view.get().text)
  return fold
}
