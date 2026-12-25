import { createEmptyState } from '../domain/defaults.js'
import { fail } from '../domain/result.js'

const LOCKED = '저장된 데이터를 읽지 못해 입력을 멈췄습니다. 화면의 안내에 따라 원본을 내려받은 뒤 복구해 주세요.'
const CONFLICT = '다른 탭(창)에서 데이터가 바뀌어 최신 내용을 다시 불러왔습니다. 방금 한 작업은 저장되지 않았으니 화면의 내용을 확인하고 다시 해 주세요.'

// 화면이 쓰는 상태 보관소. 규칙 함수(producer)의 결과가 성공일 때만 상태를 바꾸고 저장한다.
export const createStore = ({ storage, ctx, initial }) => {
  const loaded = initial ? { status: 'ok', state: initial, raw: undefined } : storage.read()
  const box = { state: createEmptyState(), raw: null, locked: false, reason: '', listeners: [] }

  // kind: 'apply'(입력) · 'replace'(전체 교체) · 'sync'(다른 탭 내용 반영). 시트 연동이 전체 교체를 구별하는 데 쓴다.
  const notify = (kind) => box.listeners.forEach((listener) => listener(box.state, kind))

  const adopt = (result) => {
    if (result.status === 'unreadable') {
      storage.rescue(result.raw)
      Object.assign(box, { locked: true, reason: result.reason, raw: result.raw })
      return
    }
    const state = result.status === 'ok' ? result.state : createEmptyState()
    Object.assign(box, { state, raw: result.raw, locked: false, reason: '' })
  }
  adopt(loaded)

  const apply = (producer) => {
    if (box.locked) return fail(LOCKED)
    const result = producer(box.state, ctx)
    if (!result.ok) return result
    const saved = storage.save(result.state, box.raw)
    if (saved.conflict) {
      adopt(saved.current)
      notify('sync')
      return { ok: false, conflict: true, error: CONFLICT }
    }
    Object.assign(box, { state: result.state, raw: saved.ok ? saved.raw : box.raw })
    notify('apply')
    return { ...result, saved: saved.ok }
  }

  // 백업 불러오기·샘플·초기화: 사용자가 확인한 전체 교체이므로 다른 탭 내용과 비교하지 않는다
  const replace = (next) => {
    const saved = storage.save(next)
    Object.assign(box, { state: next, raw: saved.ok ? saved.raw : box.raw, locked: false, reason: '' })
    notify('replace')
    return { ok: true, saved: saved.ok }
  }

  // 다른 탭에서 저장했을 때 부른다. 바뀐 것이 있으면 true
  const sync = () => {
    const current = storage.read()
    if (current.raw === box.raw) return false
    adopt(current)
    notify('sync')
    return true
  }

  const subscribe = (listener) => {
    box.listeners = [...box.listeners, listener]
    return () => {
      box.listeners = box.listeners.filter((l) => l !== listener)
    }
  }

  const status = () => ({ locked: box.locked, reason: box.reason })

  return { getState: () => box.state, apply, replace, sync, subscribe, status, storage, ctx }
}

export const browserCtx = () => ({
  newId: () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(36).slice(2)}`),
  now: () => new Date().toISOString(),
})
