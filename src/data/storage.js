import { isValidState } from '../domain/backup.js'

export const STORAGE_KEY = 'hr-web:v1'

// 브라우저 저장소는 사생활 보호 모드나 용량 초과로 언제든 실패할 수 있으므로 모든 접근을 감싼다.
// 실패하면 null 또는 false를 돌려주고, 화면에서 안내한다.
export const createStorage = (backend, key = STORAGE_KEY) => {
  const load = () => {
    if (!backend) return null
    try {
      const raw = backend.getItem(key)
      if (raw === null) return null
      const data = JSON.parse(raw)
      return isValidState(data) ? data : null
    } catch {
      return null
    }
  }

  const save = (state) => {
    if (!backend) return false
    try {
      backend.setItem(key, JSON.stringify(state))
      return true
    } catch {
      return false
    }
  }

  const clear = () => {
    if (!backend) return false
    try {
      backend.removeItem(key)
      return true
    } catch {
      return false
    }
  }

  return { load, save, clear }
}

export const getBrowserStorageBackend = () => {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}
