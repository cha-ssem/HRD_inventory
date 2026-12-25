// 2-2 다시 시도 간격과 상태 줄 문구 (src/sync/retry.js, src/sync/statusView.js)
import { describe, expect, it } from 'vitest'
import { isRetryable, retryDelayMs } from '../../src/sync/retry.js'
import { barView } from '../../src/sync/statusView.js'

const NOW = Date.parse('2026-12-24T06:00:00.000Z')
const base = { connected: true, state: 'ok', message: '', pending: 0, lastSyncAt: '2026-12-24T05:58:00.000Z', nextRetryAt: null }

describe('다시 시도', () => {
  it('30초, 1분, 2분, 5분 간격으로 늘리고 그 뒤로는 5분마다', () => {
    expect([1, 2, 3, 4, 5, 9].map(retryDelayMs)).toEqual([30_000, 60_000, 120_000, 300_000, 300_000, 300_000])
  })
  it('접속 키·형식 오류처럼 다시 해도 안 되는 오류는 다시 시도하지 않는다', () => {
    expect(['NETWORK', 'HTTP', 'BUSY', 'SERVER_ERROR', 'BAD_RESPONSE', undefined].every(isRetryable)).toBe(true)
    expect(['UNAUTHORIZED', 'UNKNOWN_ACTION', 'BAD_REQUEST', 'NEEDS_CHOICE', 'NOT_CONNECTED'].some(isRetryable)).toBe(false)
  })
})

describe('상태 줄', () => {
  it('연결하지 않았으면 이 PC에만 저장 중이라고 알린다', () => {
    expect(barView({ connected: false }, NOW)).toEqual({ tone: 'muted', text: '이 PC에만 저장 중 (구글 시트 연결 안 함)', action: 'settings', actionLabel: '시트 연결' })
  })
  it('맞춘 뒤에는 맞춘 시각을, 보낼 기록이 있으면 건수를 보여 준다', () => {
    expect(barView(base, NOW)).toMatchObject({ tone: 'ok', text: '시트와 맞춤 · 2분 전', action: 'sync' })
    expect(barView({ ...base, pending: 3 }, NOW)).toMatchObject({ tone: 'busy', text: '보낼 기록 3건 · 곧 보냅니다' })
    expect(barView({ ...base, lastSyncAt: '2026-12-24T03:00:00.000Z' }, NOW).text).toBe('시트와 맞춤 · 3시간 전')
    expect(barView({ ...base, lastSyncAt: '2026-12-24T05:59:50.000Z' }, NOW).text).toBe('시트와 맞춤 · 방금')
    expect(barView({ ...base, lastSyncAt: null, state: 'idle' }, NOW).text).toBe('시트 연결됨 · 아직 맞추지 않음')
  })
  it('맞추는 중, 인터넷 끊김, 선택 필요를 구분한다', () => {
    expect(barView({ ...base, state: 'syncing' }, NOW)).toMatchObject({ tone: 'busy', text: '시트와 맞추는 중…', action: null })
    expect(barView({ ...base, state: 'offline', pending: 2 }, NOW)).toMatchObject({ tone: 'warn', text: '인터넷 끊김 · 보낼 기록 2건 (연결되면 보냅니다)' })
    expect(barView({ ...base, state: 'offline' }, NOW).text).toBe('인터넷 끊김 (연결되면 다시 맞춥니다)')
    expect(barView({ ...base, state: 'choice' }, NOW)).toMatchObject({ tone: 'warn', action: 'settings', actionLabel: '고르러 가기' })
  })
  it('오류면 이유와 다음 시도 시각을 보여 주고 [다시 시도]를 둔다', () => {
    const view = barView({ ...base, state: 'error', message: '시트 응답 오류(500)입니다.', pending: 1, nextRetryAt: '2026-12-24T06:02:00.000Z' }, NOW)
    expect(view).toEqual({ tone: 'error', text: '시트와 맞추지 못함 · 보낼 기록 1건 · 2분 뒤 다시 시도', detail: '시트 응답 오류(500)입니다.', action: 'sync', actionLabel: '다시 시도' })
    expect(barView({ ...base, state: 'error', message: '접속 키가 맞지 않습니다.' }, NOW).text).toBe('시트와 맞추지 못함')
  })
  it('보낼 기록이 있는데 하루 넘게 맞추지 못했으면 눈에 띄게 알린다', () => {
    const old = { ...base, pending: 4, lastSyncAt: '2026-12-22T06:00:00.000Z' }
    expect(barView(old, NOW)).toMatchObject({ tone: 'error', text: '보낼 기록 4건 · 2일째 시트와 맞추지 못함' })
    expect(barView({ ...old, state: 'offline' }, NOW).tone).toBe('error')
  })
})

describe('Step 2-3 상태 줄의 겹친 기록', () => {
  it('겹친 기록이 있으면 확인하러 가게 한다 (오류·끊김 안내가 먼저)', () => {
    const conflicts = [{ key: 'a' }, { key: 'b' }]
    expect(barView({ ...base, conflicts }, NOW)).toEqual({ tone: 'warn', text: '다른 PC와 겹친 기록 2건 · 확인해 주세요', action: 'settings', actionLabel: '확인하기' })
    expect(barView({ ...base, conflicts, state: 'offline' }, NOW).text).toMatch(/^인터넷 끊김/)
  })
})
