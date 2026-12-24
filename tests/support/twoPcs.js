// 같은 가짜 시트(실제 Apps Script 코드)에 연결한 PC 여러 대를 흉내 낸다
import { createStorage } from '../../src/data/storage.js'
import { createStore } from '../../src/data/store.js'
import { loadAppsScript } from './fakeGoogle.js'

export const TOKEN = 'a'.repeat(32)

const memoryBackend = () => {
  const data = new Map()
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) }
}

export const createSheetServer = () => {
  const gs = loadAppsScript({ properties: { APP_TOKEN: TOKEN } })
  const state = { offline: false }
  const client = {
    request: async (action, payload = {}) => {
      if (state.offline) return { ok: false, code: 'NETWORK', error: '구글 시트에 연결할 수 없습니다. 인터넷 연결을 확인해 주세요.' }
      return gs.post(JSON.parse(JSON.stringify({ ...payload, action, token: TOKEN })))
    },
  }
  return { gs, client, setOffline: (value) => { state.offline = value } }
}

export const createPc = (name) => {
  const counter = { n: 0, t: 0 }
  const ctx = {
    newId: () => {
      counter.n += 1
      return `${name}-${counter.n}`
    },
    // PC마다 시각이 조금씩 흐르도록 (최신 판단 검사용)
    now: () => {
      counter.t += 1
      return `2026-12-25T00:00:${String(counter.t).padStart(2, '0')}.000Z`
    },
  }
  const store = createStore({ storage: createStorage(memoryBackend()), ctx })
  const metaBox = { meta: null }
  return { name, store, ctx, metaBox, saveMeta: (meta) => { metaBox.meta = meta } }
}
