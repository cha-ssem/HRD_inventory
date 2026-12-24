// 시트 연결 정보·진행 상태를 들고, 언제 맞출지 정한다 (입력 후 잠시 뒤, 1분마다, 인터넷이 다시 연결될 때)
import { validateSyncConfig } from './config.js'
import { withSyncLeader } from './leader.js'
import { changedRecords, countRecords } from './records.js'
import { runSync } from './syncRun.js'

export const SYNC_KEY = 'hr-web:v1:sync'
const DEBOUNCE_MS = 3000
const INTERVAL_MS = 60_000

const readJson = (kv, key) => {
  try {
    const raw = kv?.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

const writeJson = (kv, key, value) => {
  try {
    kv?.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

const toStatus = (result) => {
  if (result.ok) return { state: 'ok', message: `시트와 맞췄습니다. 받음 ${result.received}건 · 보냄 ${result.sent}건${result.rejected.length ? ` · 거절 ${result.rejected.length}건` : ''}` }
  if (result.code === 'NEEDS_CHOICE') return { state: 'choice', message: result.error, choice: { total: result.total, counts: result.counts } }
  return { state: 'error', message: result.error ?? '시트와 맞추지 못했습니다.' }
}

export const createSyncEngine = ({ store, kv, createClient, now = () => new Date().toISOString(), timers = globalThis }) => {
  // gen: 전체 교체·연결 끊기 때 올린다. 그 전에 시작한 맞추기는 결과를 저장하지 않는다.
  const box = { status: { state: 'idle', message: '', choice: null }, running: null, again: null, debounce: null, started: false, gen: 0 }
  const listeners = new Set()
  const saved = () => readJson(kv, SYNC_KEY)
  const save = (changes) => writeJson(kv, SYNC_KEY, { ...saved(), ...changes })

  const getStatus = () => {
    const data = saved()
    const pending = data?.meta ? countRecords(changedRecords(store.getState(), data.meta.snapshot)) : null
    return { ...box.status, connected: Boolean(data?.config), url: data?.config?.url ?? '', lastSyncAt: data?.lastSyncAt ?? null, pending }
  }
  const notify = () => listeners.forEach((listener) => listener(getStatus()))
  const setStatus = (status) => {
    box.status = { choice: null, ...status }
    notify()
  }

  const run = async (mode) => {
    const data = saved()
    if (!data?.config) return { ok: false, code: 'NOT_CONNECTED' }
    setStatus({ state: 'syncing', message: '시트와 맞추는 중입니다.' })
    const gen = box.gen
    const saveMeta = (meta) => gen === box.gen && save({ meta })
    const result = await runSync({ client: createClient(data.config), store, meta: data.meta, saveMeta, mode })
    if (result.ok && gen === box.gen) save({ lastSyncAt: now() })
    setStatus(toStatus(result))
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
      else if (getStatus().pending > 0 && box.status.state === 'ok') schedule()
    })
    return box.running
  }

  const schedule = () => {
    if (!saved()?.config || box.status.state === 'choice') return
    timers.clearTimeout(box.debounce)
    box.debounce = timers.setTimeout(() => syncNow('auto', { wait: false }), DEBOUNCE_MS)
  }

  const connect = (input) => {
    const valid = validateSyncConfig(input)
    if (!valid.ok) return Promise.resolve(valid)
    save({ config: valid.value, meta: null, lastSyncAt: null })
    return syncNow('auto')
  }

  // 연결만 끊는다. 이 PC 데이터는 그대로 둔다.
  const disconnect = () => {
    box.gen += 1
    try {
      kv?.removeItem(SYNC_KEY)
    } catch {
      // 지우지 못해도 상태는 끊김으로 보여 준다
    }
    setStatus({ state: 'idle', message: '' })
  }

  // 초기화·샘플·백업 불러오기로 이 PC 데이터를 통째로 바꾸면, 다음 맞추기를 처음 연결처럼 처리한다
  // (이 PC가 비었으면 시트 데이터를 받고, 둘 다 있으면 어느 쪽을 쓸지 고르게 한다)
  const relink = () => {
    if (!saved()?.config) return
    box.gen += 1
    save({ meta: null })
    setStatus({ state: 'idle', message: '이 PC 데이터를 바꿨습니다. 다음에 맞출 때 시트와 다시 맞춥니다.' })
  }

  const start = () => {
    if (box.started) return
    box.started = true
    store.subscribe((_, kind) => {
      if (kind === 'replace') relink()
      else if (kind === 'apply' && !box.running) schedule()
    })
    timers.setInterval(() => saved()?.config && syncNow('auto', { wait: false }), INTERVAL_MS)
    timers.addEventListener?.('online', () => syncNow('auto', { wait: false }))
    if (saved()?.config) syncNow('auto', { wait: false })
  }

  const subscribe = (listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }

  return { connect, disconnect, syncNow, start, subscribe, getStatus }
}
