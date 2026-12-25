// 화면 위 연결 상태 줄에 보일 문구 (Step 2-2). tone: ok · busy · warn · error · muted
import { STALE_MS } from './retry.js'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

const ago = (iso, nowMs) => {
  const gap = Math.max(0, nowMs - Date.parse(iso))
  if (gap < MINUTE) return '방금'
  if (gap < HOUR) return `${Math.floor(gap / MINUTE)}분 전`
  if (gap < DAY) return `${Math.floor(gap / HOUR)}시간 전`
  return `${Math.floor(gap / DAY)}일 전`
}

const after = (iso, nowMs) => {
  const gap = Math.max(0, Date.parse(iso) - nowMs)
  return gap < MINUTE ? '잠시 뒤 다시 시도' : `${Math.round(gap / MINUTE)}분 뒤 다시 시도`
}

const pendingText = (pending) => (pending > 0 ? ` · 보낼 기록 ${pending}건` : '')

const isStale = (status, nowMs) =>
  status.pending > 0 && Boolean(status.lastSyncAt) && nowMs - Date.parse(status.lastSyncAt) > STALE_MS

const staleDays = (status, nowMs) => Math.floor((nowMs - Date.parse(status.lastSyncAt)) / DAY)

const staleView = (status, nowMs) => ({
  tone: 'error',
  text: `보낼 기록 ${status.pending}건 · ${staleDays(status, nowMs)}일째 시트와 맞추지 못함`,
  detail: status.state === 'offline' ? '인터넷 연결을 확인해 주세요.' : status.message || '',
  action: 'sync',
  actionLabel: '다시 시도',
})

const errorView = (status, nowMs) => ({
  tone: 'error',
  text: `시트와 맞추지 못함${pendingText(status.pending)}${status.nextRetryAt ? ` · ${after(status.nextRetryAt, nowMs)}` : ''}`,
  detail: status.message,
  action: 'sync',
  actionLabel: '다시 시도',
})

// 남은 것이 모두 시트가 받지 않은 기록이면 기다려도 보내지지 않는다
const refused = (status) => (status.pending > 0 && status.pending <= (status.rejected?.length ?? 0) ? status.pending : 0)

const syncedView = (status, nowMs) => {
  if (refused(status)) return { tone: 'warn', text: `시트가 받지 않은 기록 ${status.pending}건 · 이유를 확인해 주세요`, action: 'settings', actionLabel: '확인하기' }
  if (status.pending > 0) return { tone: 'busy', text: `보낼 기록 ${status.pending}건 · 곧 보냅니다`, action: 'sync', actionLabel: '지금 맞추기' }
  if (!status.lastSyncAt) return { tone: 'muted', text: '시트 연결됨 · 아직 맞추지 않음', action: 'sync', actionLabel: '지금 맞추기' }
  return { tone: 'ok', text: `시트와 맞춤 · ${ago(status.lastSyncAt, nowMs)}`, action: 'sync', actionLabel: '지금 맞추기' }
}

// 휴대폰처럼 좁은 화면용. 판단 순서는 barView와 같다
export const shortText = (status, nowMs) => {
  if (!status.connected) return '이 PC에만 저장 중'
  if (status.state === 'choice') return '쓸 데이터를 골라 주세요'
  if (status.state === 'syncing') return '맞추는 중…'
  if (isStale(status, nowMs)) return `${staleDays(status, nowMs)}일째 못 맞춤${pendingText(status.pending)}`
  if (status.state === 'offline') return `인터넷 끊김${pendingText(status.pending)}`
  if (status.state === 'error') return `맞추지 못함${pendingText(status.pending)}`
  if (status.conflicts?.length) return `겹친 기록 ${status.conflicts.length}건`
  if (refused(status)) return `받지 않은 기록 ${status.pending}건`
  if (status.pending > 0) return `보낼 기록 ${status.pending}건`
  return status.lastSyncAt ? `시트와 맞춤 · ${ago(status.lastSyncAt, nowMs)}` : '시트 연결됨'
}

export const barView = (status, nowMs) => {
  if (!status.connected) return { tone: 'muted', text: '이 PC에만 저장 중 (구글 시트 연결 안 함)', action: 'settings', actionLabel: '시트 연결' }
  if (status.state === 'choice') return { tone: 'warn', text: '시트와 이 PC에 모두 데이터가 있습니다. 어느 쪽을 쓸지 골라 주세요', action: 'settings', actionLabel: '고르러 가기' }
  if (status.state === 'syncing') return { tone: 'busy', text: '시트와 맞추는 중…', action: null }
  if (isStale(status, nowMs)) return staleView(status, nowMs)
  if (status.state === 'offline') {
    const text = status.pending > 0 ? `인터넷 끊김 · 보낼 기록 ${status.pending}건 (연결되면 보냅니다)` : '인터넷 끊김 (연결되면 다시 맞춥니다)'
    return { tone: 'warn', text, action: null }
  }
  if (status.state === 'error') return errorView(status, nowMs)
  if (status.conflicts?.length) return { tone: 'warn', text: `다른 PC와 겹친 기록 ${status.conflicts.length}건 · 확인해 주세요`, action: 'settings', actionLabel: '확인하기' }
  return syncedView(status, nowMs)
}
