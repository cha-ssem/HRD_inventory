// 언제 시트와 맞출지 정하고 결과를 상태로 남긴다
// 입력 3초 뒤 · 1분마다 · 인터넷 재연결 시 · 실패하면 30초~5분 간격으로 다시 (Step 2-1, 2-2)
import { validateSyncConfig } from './config.js'
import { addConflicts, removeConflict, useMine } from './conflicts.js'
import { withSyncLeader } from './leader.js'
import { changedRecords, countRecords } from './records.js'
import { isRetryable, retryDelayMs } from './retry.js'
import { EMPTY_STATUS, SYNC_CONFLICTS_KEY, SYNC_KEY, SYNC_STATUS_KEY, createSyncState } from './syncState.js'
import { runSync } from './syncRun.js'

export { SYNC_CONFLICTS_KEY, SYNC_KEY, SYNC_STATUS_KEY }
const DEBOUNCE_MS = 3000
const INTERVAL_MS = 60_000
// 수료증 읽기와 구글 폼 만들기는 오래 걸리므로 보통 요청(30초)보다 오래 기다린다
const SLOW_TIMEOUT_MS = 90_000
const OFFLINE_MESSAGE = '인터넷이 끊겨 있습니다. 연결되면 보냅니다.'

const okMessage = (result) =>
  `시트와 맞췄습니다. 받음 ${result.received}건 · 보냄 ${result.sent}건${result.rejected.length ? ` · 거절 ${result.rejected.length}건` : ''}`

export const createSyncEngine = ({
  store, kv, createClient, now = () => new Date().toISOString(), timers = globalThis,
  isOnline = () => globalThis.navigator?.onLine !== false,
}) => {
  // gen: 전체 교체·연결 끊기 때 올린다. 그 전에 시작한 맞추기는 결과를 저장하지 않는다.
  const box = { running: null, again: null, debounce: null, retry: null, started: false, gen: 0 }
  const listeners = new Set()
  const db = createSyncState(kv)
  const nowMs = () => Date.parse(now())

  const getStatus = () => {
    const data = db.saved()
    const pending = data?.meta ? countRecords(changedRecords(store.getState(), data.meta.snapshot)) : null
    const status = data?.config ? db.readStatus(nowMs()) : EMPTY_STATUS
    return { ...status, connected: Boolean(data?.config), url: data?.config?.url ?? '', lastSyncAt: data?.lastSyncAt ?? null, pending, conflicts: db.readConflicts() }
  }
  const notify = () => listeners.forEach((listener) => listener(getStatus()))
  const setStatus = (changes) => {
    db.writeStatus({ choice: null, ...changes, at: now() })
    notify()
  }

  const stopRetry = () => {
    timers.clearTimeout(box.retry)
    box.retry = null
  }

  const settleFailure = (result) => {
    if (result.code === 'NEEDS_CHOICE') return setStatus({ state: 'choice', message: result.error, choice: { total: result.total, counts: result.counts }, nextRetryAt: null })
    if (!isOnline()) return setStatus({ state: 'offline', message: OFFLINE_MESSAGE, nextRetryAt: null })
    const failures = db.readStatus(nowMs()).failures + 1
    const retry = isRetryable(result.code)
    const delay = retry ? retryDelayMs(failures) : 0
    if (retry) box.retry = timers.setTimeout(() => syncNow('auto', { wait: false }), delay)
    return setStatus({ state: 'error', message: result.error ?? '시트와 맞추지 못했습니다.', failures, nextRetryAt: retry ? new Date(nowMs() + delay).toISOString() : null })
  }

  const settle = (result, gen) => {
    if (result.ok && gen === box.gen) db.save({ lastSyncAt: now() })
    if (result.ok) setStatus({ state: 'ok', message: okMessage(result), failures: 0, nextRetryAt: null, rejected: result.rejected })
    else settleFailure(result)
  }

  const run = async (mode) => {
    const data = db.saved()
    if (!data?.config) return { ok: false, code: 'NOT_CONNECTED' }
    stopRetry()
    if (!isOnline()) {
      setStatus({ state: 'offline', message: OFFLINE_MESSAGE, nextRetryAt: null })
      return { ok: false, code: 'OFFLINE' }
    }
    setStatus({ state: 'syncing', message: '시트와 맞추는 중입니다.' })
    const gen = box.gen
    const saveMeta = (meta) => gen === box.gen && db.save({ meta })
    const onConflicts = (found) => db.writeConflicts(addConflicts(db.readConflicts(), found, now()))
    const result = await runSync({ client: createClient(data.config), store, meta: data.meta, saveMeta, mode, onConflicts })
    settle(result, gen)
    return result
  }

  // 맞추는 중에 다시 부르면 끝난 뒤 한 번 더 맞춘다
  const syncNow = (mode = 'auto', { wait = true } = {}) => {
    if (box.running) {
      box.again = mode
      return box.running
    }
    box.running = Promise.resolve(withSyncLeader(() => run(mode), { wait })).finally(() => {
      box.running = null
      const next = box.again
      box.again = null
      if (next) syncNow(next, { wait: false })
      // 시트가 받지 않은 기록만 남았으면 바로 다시 보내지 않는다 (1분마다 맞출 때 다시 시도)
      else if (getStatus().pending > (getStatus().rejected?.length ?? 0) && getStatus().state === 'ok') schedule()
    })
    return box.running
  }

  // 오류·끊김·선택 대기 중에는 자동으로 맞추지 않는다 (다시 시도 타이머·재연결·사용자가 처리).
  // 다만 다시 시도 시각이 지났거나 인터넷이 돌아왔으면 맞춘다 (그 일을 맡은 탭이 닫혔을 수 있다)
  const canAuto = () => {
    if (!db.saved()?.config) return false
    const status = getStatus()
    if (status.state === 'error') return Boolean(status.nextRetryAt) && nowMs() >= Date.parse(status.nextRetryAt)
    if (status.state === 'offline') return isOnline()
    return status.state !== 'choice'
  }

  const schedule = () => {
    if (!canAuto()) return
    timers.clearTimeout(box.debounce)
    box.debounce = timers.setTimeout(() => syncNow('auto', { wait: false }), DEBOUNCE_MS)
  }

  const connect = (input) => {
    const valid = validateSyncConfig(input)
    if (!valid.ok) return Promise.resolve(valid)
    stopRetry()
    db.save({ config: valid.value, meta: null, lastSyncAt: null })
    db.writeStatus(EMPTY_STATUS)
    return syncNow('auto')
  }

  // 연결만 끊는다. 이 PC 데이터는 그대로 둔다.
  const disconnect = () => {
    box.gen += 1
    stopRetry()
    db.clearAll()
    notify()
  }

  // 초기화·샘플·백업 불러오기로 이 PC 데이터를 통째로 바꾸면, 다음 맞추기를 처음 연결처럼 처리한다
  // (이 PC가 비었으면 시트 데이터를 받고, 둘 다 있으면 어느 쪽을 쓸지 고르게 한다)
  const relink = () => {
    if (!db.saved()?.config) return
    box.gen += 1
    db.save({ meta: null })
    db.writeConflicts([])
    setStatus({ state: 'idle', message: '이 PC 데이터를 바꿨습니다. 다음에 맞출 때 시트와 다시 맞춥니다.', failures: 0, nextRetryAt: null })
  }

  const start = () => {
    if (box.started) return
    box.started = true
    store.subscribe((_, kind) => {
      if (kind === 'replace') relink()
      else if (kind === 'apply' && !box.running) schedule()
    })
    timers.setInterval(() => canAuto() && syncNow('auto', { wait: false }), INTERVAL_MS)
    timers.addEventListener?.('online', () => (db.saved()?.config ? syncNow('auto', { wait: false }) : null))
    timers.addEventListener?.('offline', () => (db.saved()?.config ? setStatus({ state: 'offline', message: OFFLINE_MESSAGE, nextRetryAt: null }) : null))
    if (db.saved()?.config) syncNow('auto', { wait: false })
  }

  const subscribe = (listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }

  // 겹친 기록 처리 (Step 2-3). choice: 'sheet'(시트 내용 그대로 두기) · 'mine'(이 PC 내용으로 바꾸기)
  const resolveConflict = (key, choice) => {
    const conflict = db.readConflicts().find((c) => c.key === key)
    if (!conflict) return { ok: false, error: '이미 처리한 겹친 기록입니다.' }
    if (choice === 'mine') {
      const result = store.apply((state, ctx) => useMine(state, conflict, ctx))
      if (!result.ok) return result
    }
    db.writeConflicts(removeConflict(db.readConflicts(), key))
    notify()
    return { ok: true }
  }

  // 기록 맞추기와 따로 서버에 묻는다
  const ask = async (what, action, payload) => {
    const config = db.saved()?.config
    if (!config) return { ok: false, code: 'NOT_CONNECTED', error: `${what} 구글 시트를 연결해야 쓸 수 있습니다. 설정에서 연결해 주세요.` }
    if (!isOnline()) return { ok: false, code: 'OFFLINE', error: '인터넷이 끊겨 있습니다. 연결한 뒤 다시 시도해 주세요.' }
    return createClient(config, { timeoutMs: SLOW_TIMEOUT_MS }).request(action, payload)
  }

  // 수료증 사진 읽기 (Step 2-4). 기록 맞추기와 따로 보내고, 결과는 저장하지 않고 돌려주기만 한다
  const readCertificate = ({ requestId, image }) => ask('수료증 읽기는', 'readCertificate', { requestId, image })

  // 교육 설문. 응답은 저장하지 않고 돌려주기만 한다
  const createSurvey = (survey) => ask('설문은', 'createSurvey', survey)
  const surveyResult = (formId) => ask('설문은', 'surveyResult', { formId })
  const setSurveyOpen = (formId, open) => ask('설문은', 'setSurveyOpen', { formId, open })

  // 설문 메일. 서버가 시트의 직원 주소로 보낸다
  const mailQuota = () => ask('메일 보내기는', 'mailQuota')
  const sendSurveyMail = (mail) => ask('메일 보내기는', 'sendSurveyMail', mail)

  // 다른 탭이 상태를 바꿨을 때(브라우저 storage 이벤트) 부른다
  const refresh = () => notify()

  return {
    connect, disconnect, syncNow, start, subscribe, getStatus, refresh, resolveConflict,
    readCertificate, createSurvey, surveyResult, setSurveyOpen, mailQuota, sendSurveyMail,
  }
}
