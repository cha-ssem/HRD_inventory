import { buildSampleState } from '../../data/sampleData.js'
import { exportBackup, parseBackup } from '../../domain/backup.js'
import { createEmptyState } from '../../domain/defaults.js'
import { updateAnnualRule } from '../../domain/leave.js'
import {
  addDepartment, addRank, removeRank, renameDepartment, setDepartmentActive,
} from '../../domain/organization.js'
import {
  badge, button, field, input, section, table, tabs,
} from '../components.js'
import { downloadText, h, readFileText, readForm } from '../dom.js'
import { confirmDialog, runAction, toast } from '../feedback.js'
import { architecturePanel } from './architectureView.js'
import { companyPanel } from './companyPanel.js'
import { leaveTypesPanel } from './leaveTypesPanel.js'
import { conflictPanel } from './conflictPanel.js'
import { syncPanel } from './syncPanel.js'

const inlineForm = (label, name, onSubmit, { buttonLabel = '추가', inputLabel, ...attrs } = {}) => {
  const form = h('form', { class: 'inline-form', 'aria-label': label },
    input(name, { required: true, maxlength: 20, 'aria-label': inputLabel ?? label, ...attrs }),
    h('button', { type: 'submit', class: 'btn btn-small' }, buttonLabel))
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    onSubmit(readForm(form)[name])
  })
  return form
}

const deptPanel = (state, store) => section('부서',
  inlineForm('부서 추가', 'name', (name) => runAction(store, (s, ctx) => addDepartment(s, name, ctx), '부서를 추가했습니다.'), { placeholder: '새 부서 이름', inputLabel: '새 부서 이름' }),
  table([
    { label: '부서 이름', render: (d) => h('div', { class: 'name-cell' }, inlineForm(`${d.name} 이름 바꾸기`, 'rename', (name) => runAction(store, (s, ctx) => renameDepartment(s, d.id, name, ctx), '이름을 바꿨습니다.'), { value: d.name, buttonLabel: '이름 저장', inputLabel: `${d.name} 새 이름` }), d.active ? null : badge('사용 중지', 'muted')) },
    { label: '', render: (d) => button(d.active ? '사용 중지' : '다시 사용', () => runAction(store, (s, ctx) => setDepartmentActive(s, d.id, !d.active, ctx), '바꿨습니다.'), 'btn-small') },
  ], state.departments, '부서가 없습니다.'))

const rankPanel = (state, store) => section('직급',
  inlineForm('직급 추가', 'rank', (name) => runAction(store, (s, ctx) => addRank(s, name, ctx), '직급을 추가했습니다.'), { placeholder: '새 직급', inputLabel: '새 직급' }),
  h('div', { class: 'chips' }, state.ranks.map((rank) =>
    h('span', { class: 'chip' }, rank, button('×', () => runAction(store, (s, ctx) => removeRank(s, rank, ctx), '직급을 지웠습니다.'), 'chip-remove', { 'aria-label': `${rank} 지우기` })))))

const rulePanel = (state, store) => {
  const rule = state.settings.annualLeaveRule
  const form = h('form', { class: 'form', 'aria-label': '연차 규칙' },
    h('div', { class: 'grid' },
      field('1년 미만', h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'firstYearMonthly', checked: rule.firstYearMonthly }), '만근 1개월마다 1일 (최대 11일)')),
      field('1년 이상 기본 일수', input('base', { type: 'number', min: 1, max: 30, value: rule.base })),
      field('가산 주기 (년)', input('addEveryYears', { type: 'number', min: 1, max: 10, value: rule.addEveryYears })),
      field('최대 일수', input('max', { type: 'number', min: 1, max: 60, value: rule.max }))),
    h('div', { class: 'actions' }, h('button', { type: 'submit', class: 'btn btn-primary' }, '저장')))
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    runAction(store, (s, ctx) => updateAnnualRule(s, readForm(form), ctx), '연차 규칙을 저장했습니다.')
  })
  return section('연차 규칙', h('p', { class: 'muted' }, '기본값은 근로기준법 제60조를 예시로 넣은 것입니다. 입사일 기준이며, 회사 규정(회계연도 기준 등)과 다르면 노무 담당자와 확인해 주세요.'), form)
}

const replaceAll = async (store, message, next, done) => {
  if (!(await confirmDialog(message, '진행'))) return
  const { saved } = store.replace(next)
  toast(saved ? done : '브라우저에 저장하지 못했습니다.', saved ? 'ok' : 'error')
}

const savedWhere = (connected) => (connected
  ? '데이터는 이 PC와 연결한 구글 시트에 함께 저장됩니다. 만일에 대비해 정기적으로 백업 파일을 내려받아 두세요.'
  : '데이터는 이 PC의 브라우저에만 저장됩니다. 브라우저 기록을 지우면 사라질 수 있으니 정기적으로 백업 파일을 내려받아 두세요.')

const dataPanel = (store, today, connected) => {
  const fileInput = h('input', { type: 'file', accept: '.json,application/json', 'aria-label': '백업 파일 불러오기' })
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0]
    if (!file) return
    const parsed = parseBackup(await readFileText(file))
    if (!parsed.ok) {
      toast(parsed.error, 'error')
      return
    }
    await replaceAll(store, '지금 데이터를 백업 파일 내용으로 모두 바꿀까요?', parsed.state, '백업을 불러왔습니다.')
  })
  const backup = () => downloadText(`인사관리_백업_${today}.json`, exportBackup(store.getState()), 'application/json')
  return section('데이터',
    h('p', { class: 'muted' }, savedWhere(connected)),
    h('div', { class: 'actions wrap' },
      button('백업 내려받기', backup, 'btn-primary'),
      h('label', { class: 'btn file-btn' }, '백업 불러오기', fileInput)),
    h('div', { class: 'danger-zone' },
      h('p', { class: 'muted' }, '아래 작업은 지금 데이터를 모두 바꾸거나 지웁니다. 먼저 백업을 내려받아 두세요.'),
      h('div', { class: 'actions wrap' },
        button('샘플 데이터 불러오기', () => replaceAll(store, '지금 데이터를 가상 샘플 데이터(직원 30명)로 모두 바꿀까요?', buildSampleState(today), '샘플 데이터를 불러왔습니다.')),
        button('전체 초기화', () => replaceAll(store, '모든 데이터를 지울까요? 먼저 백업을 내려받아 두세요.', createEmptyState(), '초기화했습니다.'), 'btn-danger'))))
}

const tabItems = (conflicts) => [
  ['data', conflicts ? `시트·데이터 (겹침 ${conflicts}건)` : '시트·데이터'], ['org', '회사·부서·직급'], ['leave', '휴가 규칙'],
]

export const renderSettings = ({ store, state, params, today, sync, navigate }) => {
  const status = sync?.getStatus()
  const items = tabItems(status?.conflicts.length ?? 0)
  const tab = items.some(([key]) => key === params.tab) ? params.tab : 'data'
  const panels = {
    data: () => [conflictPanel(sync, state), h('div', { class: 'two-col settings-data' }, syncPanel(sync, store, today), h('div', { class: 'settings-stack' }, dataPanel(store, today, Boolean(status?.connected)), architecturePanel()))],
    org: () => h('div', { class: 'two-col settings-org' }, deptPanel(state, store), h('div', { class: 'settings-stack' }, companyPanel(state, store), rankPanel(state, store))),
    leave: () => h('div', { class: 'two-col settings-leave' }, rulePanel(state, store), leaveTypesPanel(state, store)),
  }
  return h('div', { class: 'compact' },
    h('div', { class: 'page-head with-tabs' }, h('h1', {}, '설정'), tabs(items, tab, (key) => navigate(`/settings?tab=${key}`))),
    panels[tab]())
}
