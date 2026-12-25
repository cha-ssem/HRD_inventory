// 시트 연결 정보와 진행 상태를 브라우저에 저장한다. 같은 PC의 탭들이 함께 읽는다.
export const SYNC_KEY = 'hr-web:v1:sync'
export const SYNC_STATUS_KEY = 'hr-web:v1:sync-status'
// 겹친 기록 (Step 2-3). 연결을 끊어도 남긴다 (이 PC에서 고친 내용이므로).
export const SYNC_CONFLICTS_KEY = 'hr-web:v1:sync-conflicts'
// 맞추는 중에 탭을 닫으면 「맞추는 중」이 남는다. 이보다 오래되면 무시한다.
const SYNCING_STALE_MS = 2 * 60_000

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

const remove = (kv, key) => {
  try {
    kv?.removeItem(key)
  } catch {
    // 지우지 못해도 화면은 연결 끊김으로 보여 준다
  }
}

export const EMPTY_STATUS = { state: 'idle', message: '', choice: null, failures: 0, nextRetryAt: null, rejected: [], at: null }

export const createSyncState = (kv) => {
  const saved = () => readJson(kv, SYNC_KEY)
  const save = (changes) => writeJson(kv, SYNC_KEY, { ...saved(), ...changes })
  const readStatus = (nowMs) => {
    const status = { ...EMPTY_STATUS, ...readJson(kv, SYNC_STATUS_KEY) }
    const stuck = status.state === 'syncing' && (!status.at || nowMs - Date.parse(status.at) > SYNCING_STALE_MS)
    return stuck ? { ...status, state: 'idle', message: '' } : status
  }
  const writeStatus = (changes) => writeJson(kv, SYNC_STATUS_KEY, { ...readJson(kv, SYNC_STATUS_KEY), ...changes })
  const clearAll = () => {
    remove(kv, SYNC_KEY)
    remove(kv, SYNC_STATUS_KEY)
  }
  const readConflicts = () => {
    const list = readJson(kv, SYNC_CONFLICTS_KEY)
    return Array.isArray(list) ? list : []
  }
  const writeConflicts = (list) => writeJson(kv, SYNC_CONFLICTS_KEY, list)
  return { saved, save, readStatus, writeStatus, clearAll, readConflicts, writeConflicts }
}
