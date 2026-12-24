import { createEmptyState } from '../domain/defaults.js'

// 화면이 쓰는 상태 보관소. 규칙 함수(producer)의 결과가 성공일 때만 상태를 바꾸고 저장한다.
export const createStore = ({ storage, ctx, initial }) => {
  const box = { state: initial ?? storage.load() ?? createEmptyState(), listeners: [] }

  const notify = () => box.listeners.forEach((listener) => listener(box.state))

  const commit = (next) => {
    box.state = next
    const saved = storage.save(next)
    notify()
    return saved
  }

  const apply = (producer) => {
    const result = producer(box.state, ctx)
    if (!result.ok) return result
    const saved = commit(result.state)
    return { ...result, saved }
  }

  const replace = (next) => ({ ok: true, saved: commit(next) })

  const subscribe = (listener) => {
    box.listeners = [...box.listeners, listener]
    return () => {
      box.listeners = box.listeners.filter((l) => l !== listener)
    }
  }

  return { getState: () => box.state, apply, replace, subscribe, ctx }
}

export const browserCtx = () => ({
  newId: () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(36).slice(2)}`),
  now: () => new Date().toISOString(),
})
