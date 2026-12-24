import { describe, expect, it, vi } from 'vitest'
import { STORAGE_KEY, createStorage, getBrowserStorageBackend } from '../../src/data/storage.js'
import { browserCtx, createStore } from '../../src/data/store.js'
import { addDepartment } from '../../src/domain/organization.js'
import { createEmptyState } from '../../src/domain/defaults.js'
import { makeCtx } from './helpers.js'

const memoryBackend = () => {
  const data = new Map()
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, v),
    removeItem: (k) => data.delete(k),
  }
}

describe('저장소', () => {
  it('저장하고 다시 읽으며, 깨진 값은 읽을 수 없음으로 알려 준다', () => {
    const backend = memoryBackend()
    const storage = createStorage(backend)
    expect(storage.read()).toEqual({ status: 'empty', raw: null })
    expect(storage.save(createEmptyState()).ok).toBe(true)
    expect(storage.read()).toMatchObject({ status: 'ok', state: createEmptyState() })
    backend.setItem(STORAGE_KEY, '{broken')
    expect(storage.read()).toMatchObject({ status: 'unreadable', reason: 'invalid' })
    backend.setItem(STORAGE_KEY, '{"a":1}')
    expect(storage.read().status).toBe('unreadable')
    expect(storage.clear()).toBe(true)
    expect(storage.read().status).toBe('empty')
  })

  it('저장소가 없거나 실패해도 멈추지 않는다', () => {
    const none = createStorage(null)
    expect(none.read().status).toBe('empty')
    expect(none.save({}).ok).toBe(false)
    expect(none.clear()).toBe(false)
    expect(none.rescue('x')).toBe(false)
    expect(none.readRescue()).toBeNull()
    const fail = () => { throw new Error('x') }
    const broken = createStorage({ getItem: fail, setItem: fail, removeItem: fail })
    expect(broken.read().status).toBe('empty')
    expect(broken.save({}).ok).toBe(false)
    expect(broken.clear()).toBe(false)
    expect(broken.rescue('x')).toBe(false)
    expect(broken.readRescue()).toBeNull()
  })

  it('브라우저가 아니면 저장소를 null로 준다', () => {
    expect(getBrowserStorageBackend()).toBeNull()
  })
})

describe('상태 보관소', () => {
  it('성공한 결과만 반영·저장하고 구독자에게 알린다', () => {
    const storage = createStorage(memoryBackend())
    const store = createStore({ storage, ctx: makeCtx('d') })
    const listener = vi.fn()
    const unsubscribe = store.subscribe(listener)
    const result = store.apply((state, ctx) => addDepartment(state, '생산', ctx))
    expect(result).toMatchObject({ ok: true, saved: true })
    expect(store.getState().departments).toHaveLength(1)
    expect(storage.read().state.departments).toHaveLength(1)
    expect(store.apply((state, ctx) => addDepartment(state, '생산', ctx)).ok).toBe(false)
    expect(listener).toHaveBeenCalledTimes(1)
    unsubscribe()
    store.replace(createEmptyState())
    expect(listener).toHaveBeenCalledTimes(1)
    expect(store.getState().departments).toHaveLength(0)
  })

  it('저장된 상태가 있으면 그것으로 시작한다', () => {
    const storage = createStorage(memoryBackend())
    storage.save({ ...createEmptyState(), ranks: ['사원'] })
    expect(createStore({ storage, ctx: makeCtx() }).getState().ranks).toEqual(['사원'])
  })

  it('브라우저용 번호·시각을 만든다', () => {
    const ctx = browserCtx()
    expect(ctx.newId()).not.toBe(ctx.newId())
    expect(ctx.now()).toMatch(/^\d{4}-\d{2}-\d{2}T/)
  })
})
