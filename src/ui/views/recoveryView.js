// 저장 데이터를 읽지 못했을 때(2-0 리뷰 H1)와 화면 오류가 났을 때(M1) 보여 주는 안내 화면
import { buildSampleState } from '../../data/sampleData.js'
import { exportBackup, parseBackup } from '../../domain/backup.js'
import { createEmptyState } from '../../domain/defaults.js'
import { button, pageHeader, section } from '../components.js'
import { downloadText, h, readFileText } from '../dom.js'
import { confirmDialog, toast } from '../feedback.js'

const REASON_TEXT = {
  newer: '이 데이터는 더 새로운 버전의 프로그램에서 저장된 것으로 보입니다. 페이지를 새로고침해 최신 버전으로 열어 보세요.',
  invalid: '저장된 데이터가 손상되었거나 형식이 맞지 않습니다.',
}

const restoreButton = (store) => {
  const fileInput = h('input', { type: 'file', accept: '.json,application/json', 'aria-label': '복구용 백업 파일' })
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0]
    fileInput.value = ''
    if (!file) return
    const parsed = parseBackup(await readFileText(file))
    if (!parsed.ok) {
      toast(parsed.error, 'error')
      return
    }
    if (await confirmDialog('이 백업 파일로 복구할까요?', '복구')) {
      store.replace(parsed.state)
      toast('백업으로 복구했습니다.')
    }
  })
  return h('label', { class: 'btn file-btn' }, '백업 파일로 복구', fileInput)
}

const startOver = (store) => async () => {
  if (!(await confirmDialog('읽지 못한 원본은 이 브라우저에 따로 보관한 채로 새로 시작할까요?', '새로 시작'))) return
  store.replace(createEmptyState())
  toast('새로 시작했습니다. 보관한 원본은 이 브라우저에 그대로 남아 있습니다.')
}

export const renderRecovery = ({ store, today }) => {
  const { reason } = store.status()
  const raw = store.storage.readRescue() ?? ''
  return h('div', {},
    pageHeader('저장된 데이터를 확인해 주세요', '기존 데이터를 지우지 않도록 입력을 멈췄습니다.'),
    section('무슨 일인가요?',
      h('p', {}, REASON_TEXT[reason] ?? REASON_TEXT.invalid),
      h('p', { class: 'muted' }, '원본은 이 브라우저 안에 따로 보관했습니다. 먼저 원본을 내려받아 두고, 아래 중 하나를 고르세요.'),
      h('div', { class: 'actions wrap' },
        button('원본 내려받기', () => downloadText(`인사관리_원본_${today}.json`, raw, 'application/json'), 'btn-primary'),
        restoreButton(store),
        button('빈 상태로 새로 시작', startOver(store), 'btn-danger'))),
    section('샘플로 둘러보기',
      h('p', { class: 'muted' }, '프로그램만 확인하려면 가상 샘플 데이터로 시작할 수도 있습니다. 원본 보관본은 그대로 남습니다.'),
      button('샘플 데이터로 시작', async () => {
        if (await confirmDialog('가상 샘플 데이터로 시작할까요?', '시작')) store.replace(buildSampleState(today))
      })))
}

export const renderError = ({ store, today }) => h('div', {},
  pageHeader('화면을 표시하지 못했습니다', '데이터는 그대로 있습니다.'),
  section('다음 순서로 해 보세요',
    h('ol', { class: 'steps' },
      h('li', {}, '[데이터 내려받기]로 지금 데이터를 파일로 받아 둡니다.'),
      h('li', {}, h('a', { href: '#/' }, '인사관리 대시보드'), '나 다른 메뉴로 이동해 봅니다.'),
      h('li', {}, '계속 이 화면이 나오면 ', h('a', { href: '#/settings' }, '설정'), '에서 백업으로 복구합니다.')),
    h('div', { class: 'actions' },
      button('데이터 내려받기', () => downloadText(`인사관리_백업_${today}.json`, exportBackup(store.getState()), 'application/json'), 'btn-primary'))))
