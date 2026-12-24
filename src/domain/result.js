// 규칙 함수의 결과 형식: 성공하면 새 상태, 실패하면 화면에 보여 줄 한국어 안내
export const ok = (state, value) => ({ ok: true, state, value })
export const fail = (error) => ({ ok: false, error })

export const clean = (value) => (typeof value === 'string' ? value.trim() : '')

export const replaceById = (list, id, update) => list.map((item) => (item.id === id ? { ...item, ...update } : item))
