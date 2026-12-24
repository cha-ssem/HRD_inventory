// 설정 → 구글 시트 연결 (Step 2-1)
import { exportBackup } from '../../domain/backup.js'
import { button, field, input, section } from '../components.js'
import { downloadText, h, readForm } from '../dom.js'
import { confirmDialog, toast } from '../feedback.js'

const TONE = { ok: 'ok', error: 'warn', choice: 'warn', offline: 'warn', syncing: '' }

const TABLE_LABELS = {
  employees: '직원', departments: '부서', courses: '교육과정', enrollments: '수강', attendance: '근태', leaves: '휴가',
  leaveTypes: '휴가 종류', competencies: '역량', cycles: '평가 회차', reviews: '평가', settings: '설정',
}

// 시트가 받지 않은 기록 (Step 2-2). 보통은 없고, 있으면 관리자에게 알릴 수 있게 이유를 보여 준다.
const rejectedList = (rejected) => (rejected?.length ? h('div', { class: 'choice' },
  h('p', {}, h('strong', {}, `시트가 받지 않은 기록 ${rejected.length}건`), ' — 이 PC에는 남아 있습니다. 계속 나오면 백업 파일을 내려받아 담당자에게 전달해 주세요.'),
  h('ul', {}, rejected.slice(0, 10).map((r) => h('li', {}, `${TABLE_LABELS[r.table] ?? r.table} · ${r.reason}`)))) : null)

const timeText = (iso) => (iso ? new Date(iso).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }) : '아직 없음')

// 주소 가운데를 가려서 화면을 보는 사람이 배포 번호를 옮겨 적지 못하게 한다
const maskUrl = (url) => url.replace(/(\/s\/)([A-Za-z0-9_-]{6})[A-Za-z0-9_-]+([A-Za-z0-9_-]{4})(\/exec)$/, '$1$2…$3$4')

const report = (result) => {
  if (result?.ok) toast('시트와 맞췄습니다.')
  else if (result?.code === 'NEEDS_CHOICE') toast('어느 쪽 데이터를 쓸지 골라 주세요.', 'error')
  else if (result?.error) toast(result.error, 'error')
}

const connectForm = (engine) => {
  const form = h('form', { class: 'form', 'aria-label': '시트 연결' },
    h('div', { class: 'grid' },
      field('Apps Script 웹 앱 주소', input('url', { type: 'url', required: true, placeholder: 'https://script.google.com/macros/s/…/exec' })),
      field('접속 키', input('token', { type: 'password', required: true, autocomplete: 'off' }), 'setup 실행 로그에 나온 키')),
    h('div', { class: 'actions' }, h('button', { type: 'submit', class: 'btn btn-primary' }, '연결')))
  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    report(await engine.connect(readForm(form)))
  })
  return form
}

const choiceBox = (engine, store, status, today) => {
  const backup = () => downloadText(`인사관리_백업_${today}.json`, exportBackup(store.getState()), 'application/json')
  const adopt = async () => {
    if (await confirmDialog('이 PC 데이터 대신 시트 데이터를 받을까요? 이 PC 데이터는 사라지니 먼저 백업을 내려받아 두세요.', '시트 데이터 받기')) report(await engine.syncNow('adopt'))
  }
  const upload = async () => {
    if (await confirmDialog(`시트의 기록 ${status.choice.total}건을 지우고 이 PC 데이터로 바꿀까요? 다른 PC는 다시 연결해야 합니다.`, '시트 바꾸기')) report(await engine.syncNow('upload'))
  }
  return h('div', { class: 'choice' },
    h('p', {}, h('strong', {}, `시트에 기록 ${status.choice.total}건이 있고, 이 PC에도 데이터가 있습니다.`), ' 어느 쪽 데이터를 쓸지 골라 주세요.'),
    h('div', { class: 'actions wrap' },
      button('백업 내려받기', backup),
      button('시트 데이터 받기 (이 PC 데이터 대신)', adopt, 'btn-primary'),
      button('이 PC 데이터로 시트 바꾸기', upload, 'btn-danger')))
}

const connectedView = (engine, store, status, today) => {
  const disconnect = async () => {
    if (await confirmDialog('시트 연결을 끊을까요? 이 PC 데이터는 그대로 남습니다.', '연결 끊기')) engine.disconnect()
  }
  return h('div', {},
    h('dl', { class: 'facts' },
      h('dt', {}, '연결한 시트'), h('dd', {}, maskUrl(status.url)),
      h('dt', {}, '상태'), h('dd', { class: `status-${TONE[status.state] ?? ''}` }, status.message || '연결됨'),
      h('dt', {}, '마지막으로 맞춘 시각'), h('dd', {}, timeText(status.lastSyncAt)),
      h('dt', {}, '아직 보내지 않은 기록'), h('dd', {}, status.pending === null ? '-' : `${status.pending}건`)),
    status.state === 'choice' ? choiceBox(engine, store, status, today) : null,
    rejectedList(status.rejected),
    h('div', { class: 'actions' },
      button(status.state === 'syncing' ? '맞추는 중…' : '지금 맞추기', async () => report(await engine.syncNow()), 'btn-primary', { disabled: status.state === 'syncing' }),
      button('연결 끊기', disconnect)))
}

export const syncPanel = (engine, store, today) => {
  if (!engine) return null
  const status = engine.getStatus()
  return section('구글 시트 연결',
    h('p', { class: 'muted' }, '여러 PC에서 같은 데이터를 보려면 회사(인사 담당자) 구글 계정의 시트에 연결합니다. 입력하면 잠시 뒤, 그리고 1분마다 자동으로 맞춥니다. 시트 공유 링크는 공개하지 마세요.'),
    status.connected ? connectedView(engine, store, status, today) : connectForm(engine))
}
