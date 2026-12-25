import { isValidState } from '../domain/backup.js'
import { fillNewLists, STATE_VERSION } from '../domain/defaults.js'

export const STORAGE_KEY = 'hr-web:v1'
export const RESCUE_KEY = `${STORAGE_KEY}:rescue`

// 브라우저 저장소는 사생활 보호 모드나 용량 초과로 언제든 실패할 수 있으므로 모든 접근을 감싼다.
const safely = (fn, fallback) => {
  try {
    return fn()
  } catch {
    return fallback
  }
}

const versionOf = (raw) => safely(() => JSON.parse(raw)?.version, undefined)

// 읽기 결과: empty(저장된 것 없음) · ok · unreadable(읽을 수 없음, reason: newer|invalid)
const classify = (raw) => {
  if (raw === null || raw === undefined) return { status: 'empty', raw: null }
  const state = safely(() => JSON.parse(raw), undefined)
  if (isValidState(state)) return { status: 'ok', state: fillNewLists(state), raw }
  const newer = typeof versionOf(raw) === 'number' && versionOf(raw) > STATE_VERSION
  return { status: 'unreadable', raw, reason: newer ? 'newer' : 'invalid' }
}

export const createStorage = (backend, key = STORAGE_KEY) => {
  const rescueKey = key === STORAGE_KEY ? RESCUE_KEY : `${key}:rescue`
  const getRaw = () => (backend ? safely(() => backend.getItem(key), null) : null)

  const read = () => classify(getRaw())

  // expectedRaw를 주면, 저장소가 그 사이 다른 탭에서 바뀌었을 때 저장하지 않는다 (2-0 리뷰 H2)
  const save = (state, expectedRaw) => {
    if (!backend) return { ok: false }
    if (expectedRaw !== undefined && getRaw() !== expectedRaw) return { ok: false, conflict: true, current: read() }
    const raw = JSON.stringify(state)
    return safely(() => {
      backend.setItem(key, raw)
      return { ok: true, raw }
    }, { ok: false })
  }

  // 읽지 못한 원본을 지우지 않도록 따로 보관한다 (2-0 리뷰 H1)
  const rescue = (raw) => Boolean(backend) && safely(() => {
    backend.setItem(rescueKey, raw)
    return true
  }, false)

  const readRescue = () => (backend ? safely(() => backend.getItem(rescueKey), null) : null)

  const clear = () => Boolean(backend) && safely(() => {
    backend.removeItem(key)
    return true
  }, false)

  return { read, save, rescue, readRescue, clear }
}

export const getBrowserStorageBackend = () => safely(() => globalThis.localStorage ?? null, null)
