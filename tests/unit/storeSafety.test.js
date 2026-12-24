// 2-0 리뷰 H1·H2: 저장 데이터를 잃지 않는다
import { describe, expect, it } from 'vitest'
import { RESCUE_KEY, STORAGE_KEY, createStorage } from '../../src/data/storage.js'
import { createStore } from '../../src/data/store.js'
import { buildSampleState } from '../../src/data/sampleData.js'
import { createEmptyState, STATE_VERSION } from '../../src/domain/defaults.js'
import { addDepartment } from '../../src/domain/organization.js'
import { makeCtx } from './helpers.js'

const memoryBackend = (init = {}) => {
  const data = new Map(Object.entries(init))
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k), data }
}
const add = (name) => (s, ctx) => addDepartment(s, name, ctx)
const sample = () => buildSampleState('2026-12-24')

describe('H1 읽지 못한 저장 데이터를 덮어쓰지 않는다', () => {
  it('깨진 데이터는 원본을 따로 보관하고, 입력을 막는다', () => {
    const backend = memoryBackend({ [STORAGE_KEY]: '{broken' })
    const store = createStore({ storage: createStorage(backend), ctx: makeCtx() })
    expect(store.status()).toMatchObject({ locked: true, reason: 'invalid' })
    expect(backend.data.get(RESCUE_KEY)).toBe('{broken')
    const result = store.apply(add('생산'))
    expect(result.ok).toBe(false)
    expect(result.error).toMatch(/저장된 데이터를 읽지 못해/)
    expect(backend.data.get(STORAGE_KEY)).toBe('{broken')
  })
  it('더 새로운 형식으로 저장된 데이터는 이유를 구분한다', () => {
    const raw = JSON.stringify({ ...sample(), version: STATE_VERSION + 1 })
    const store = createStore({ storage: createStorage(memoryBackend({ [STORAGE_KEY]: raw })), ctx: makeCtx() })
    expect(store.status()).toMatchObject({ locked: true, reason: 'newer' })
  })
  it('[새로 시작]이나 [백업 불러오기](replace)는 막힌 상태를 풀고 저장한다. 보관한 원본은 남는다', () => {
    const backend = memoryBackend({ [STORAGE_KEY]: '{broken' })
    const store = createStore({ storage: createStorage(backend), ctx: makeCtx() })
    expect(store.replace(createEmptyState())).toMatchObject({ ok: true, saved: true })
    expect(store.status().locked).toBe(false)
    expect(store.apply(add('생산')).ok).toBe(true)
    expect(backend.data.get(RESCUE_KEY)).toBe('{broken')
  })
  it('보관할 원본을 꺼낼 수 있다', () => {
    const storage = createStorage(memoryBackend({ [STORAGE_KEY]: '{broken' }))
    createStore({ storage, ctx: makeCtx() })
    expect(storage.readRescue()).toBe('{broken')
  })
})

describe('H2 여러 탭에서 써도 다른 탭 입력을 지우지 않는다', () => {
  it('다른 탭이 먼저 저장했으면 저장하지 않고 최신 내용으로 바꾼 뒤 알린다', () => {
    const backend = memoryBackend()
    const a = createStore({ storage: createStorage(backend), ctx: makeCtx('a') })
    const b = createStore({ storage: createStorage(backend), ctx: makeCtx('b') })
    expect(b.apply(add('B탭 부서')).ok).toBe(true)
    const result = a.apply(add('A탭 부서'))
    expect(result).toMatchObject({ ok: false, conflict: true })
    expect(result.error).toMatch(/다른 탭/)
    expect(a.getState().departments.map((d) => d.name)).toEqual(['B탭 부서'])
    expect(a.apply(add('A탭 부서')).ok).toBe(true)
    const saved = JSON.parse(backend.data.get(STORAGE_KEY)).departments.map((d) => d.name)
    expect(saved).toEqual(['B탭 부서', 'A탭 부서'])
  })
  it('sync: 다른 탭의 저장을 받아 화면 상태를 바꾸고 바뀌었는지 알려 준다', () => {
    const backend = memoryBackend()
    const a = createStore({ storage: createStorage(backend), ctx: makeCtx('a') })
    const b = createStore({ storage: createStorage(backend), ctx: makeCtx('b') })
    expect(a.sync()).toBe(false)
    b.apply(add('생산'))
    const seen = []
    a.subscribe((s) => seen.push(s.departments.length))
    expect(a.sync()).toBe(true)
    expect(seen).toEqual([1])
    expect(a.apply(add('품질')).ok).toBe(true)
  })
  it('다른 탭이 읽을 수 없는 데이터를 남기면 입력을 막는다', () => {
    const backend = memoryBackend()
    const a = createStore({ storage: createStorage(backend), ctx: makeCtx('a') })
    backend.setItem(STORAGE_KEY, '{broken')
    a.sync()
    expect(a.status().locked).toBe(true)
  })
})
