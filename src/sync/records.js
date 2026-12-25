// 시트와 주고받는 기록 단위 규칙 (화면과 무관한 순수 함수)
// snapshot: { 표 이름: { 번호: 마지막으로 시트와 맞춘 고친 시각 } }. 이것과 다른 기록이 「아직 보내지 않은 변경」이다.
import { createEmptyState } from '../domain/defaults.js'
import { stateProblem } from '../domain/stateSchema.js'
import { sameContent } from './conflicts.js'

export const LIST_TABLES = ['employees', 'departments', 'courses', 'enrollments', 'attendance', 'leaves', 'leaveTypes', 'competencies', 'cycles', 'reviews', 'issuances', 'surveys']
export const SETTINGS_TABLE = 'settings'
export const SETTINGS_ID = 'settings'
const DATA_TABLES = LIST_TABLES.filter((t) => t !== 'leaveTypes')

export const versionOf = (record) => String(record?.updatedAt ?? record?.createdAt ?? '')

// 직급 목록, 연차 규칙, 회사 정보와 로고, 설문 기본 문항은 설정 기록 하나로 주고받는다
const pickSet = (from, keys) => Object.fromEntries(keys.filter((key) => from[key] !== undefined).map((key) => [key, from[key]]))
const OPTIONAL_KEYS = ['company', 'logo', 'surveyQuestions']
const settingsRecord = (state) => ({
  id: SETTINGS_ID, ranks: state.ranks, annualLeaveRule: state.settings.annualLeaveRule, ...pickSet(state.settings, OPTIONAL_KEYS), updatedAt: state.settings.updatedAt ?? '',
})

export const toTables = (state) => ({
  ...Object.fromEntries(LIST_TABLES.map((t) => [t, state[t]])),
  [SETTINGS_TABLE]: [settingsRecord(state)],
})

export const countRecords = (tables) => Object.values(tables).reduce((sum, list) => sum + list.length, 0)

// 기본 휴가 종류·직급만 있는 상태는 비어 있다고 본다
export const isLocalEmpty = (state) => DATA_TABLES.every((t) => state[t].length === 0)

export const changedRecords = (state, snapshot) => Object.fromEntries(
  Object.entries(toTables(state))
    .map(([table, list]) => [table, list.filter((r) => (snapshot[table] ?? {})[r.id] !== versionOf(r))])
    .filter(([, list]) => list.length > 0),
)

// 표마다 앞에서부터 모아 최대 max건
export const takeBatch = (tables, max) => Object.entries(tables).reduce((acc, [table, list]) => {
  const room = max - countRecords(acc)
  return room > 0 ? { ...acc, [table]: list.slice(0, room) } : acc
}, {})

const upsert = (list, record) => {
  const index = list.findIndex((r) => r.id === record.id)
  return index < 0 ? [...list, record] : list.map((r, i) => (i === index ? record : r))
}

export const applyRecord = (state, table, record) => {
  if (table !== SETTINGS_TABLE) return { ...state, [table]: upsert(state[table], record) }
  // 나중에 생긴 칸(회사 정보, 로고, 설문 문항)을 모르는 예전 화면이 보낸 설정에는 그 칸이 없다. 그때는 이 PC 것을 지우지 않는다
  return { ...state, ranks: record.ranks, settings: { ...state.settings, annualLeaveRule: record.annualLeaveRule, ...pickSet(record, OPTIONAL_KEYS), updatedAt: record.updatedAt } }
}

const localOf = (state, table, id) => (table === SETTINGS_TABLE ? settingsRecord(state) : state[table].find((r) => r.id === id))

// 받은 기록 하나를 어떻게 할지 정한다 (Step 2-3: 고친 시각이 아니라 「마지막으로 맞춘 판」을 기준으로 본다)
// take: 받는다 · keep: 이 PC 것을 두고 다음에 보낸다 · conflict: 시트 것을 받고 이 PC 것은 겹친 기록으로 보관
const decide = (local, synced, remote) => {
  if (!local || synced === versionOf(local)) return 'take'
  if (synced === versionOf(remote)) return 'keep'
  return sameContent(local, remote) ? 'take' : 'conflict'
}

// 시트에서 받은 기록을 합친다. adopt면 이 PC 데이터 대신 시트 데이터를 쓴다(빈 상태에서 시작).
export const mergeRemote = (state, snapshot, remoteTables, { adopt = false } = {}) => {
  const base = adopt ? createEmptyState() : state
  const start = { state: base, snapshot, taken: 0, conflicts: [] }
  const merged = Object.entries(remoteTables).reduce((acc, [table, records]) => {
    if (table !== SETTINGS_TABLE && !LIST_TABLES.includes(table)) return acc
    return records.reduce((inner, remote) => {
      const local = localOf(inner.state, table, remote.id)
      const synced = (inner.snapshot[table] ?? {})[remote.id]
      const tableSnap = { ...(inner.snapshot[table] ?? {}), [remote.id]: versionOf(remote) }
      // 이 PC에 같은 시각·같은 내용의 기록이 이미 있으면(방금 보낸 기록 등) 화면은 그대로 두고 맞춘 시각만 남긴다.
      // 시각만 같고 내용이 다르면(두 PC가 같은 순간에 고침) 아래에서 겹침으로 판단한다
      if (!adopt && local && versionOf(local) === versionOf(remote) && sameContent(local, remote)) return { ...inner, snapshot: { ...inner.snapshot, [table]: tableSnap } }
      const decision = adopt ? 'take' : decide(local, synced, remote)
      if (decision === 'keep') return inner
      const conflicts = decision === 'conflict'
        ? [...inner.conflicts, { key: `${table}:${remote.id}`, table, id: remote.id, mine: local, theirs: remote }]
        : inner.conflicts
      return { state: applyRecord(inner.state, table, remote), snapshot: { ...inner.snapshot, [table]: tableSnap }, taken: inner.taken + 1, conflicts }
    }, acc)
  }, start)
  const problem = merged.taken > 0 || adopt ? stateProblem(merged.state) : ''
  return problem ? { ok: false, error: `시트에서 받은 데이터 형식이 맞지 않아 반영하지 않았습니다. ${problem}` } : { ok: true, ...merged }
}

// 시트가 받은 기록은 보낸 시각으로 맞춘 것으로 표시한다 (보낸 뒤 다시 고친 기록은 시각이 달라 다음에 또 보낸다)
export const markSent = (snapshot, accepted) => accepted.reduce((acc, { table, id, version }) => ({
  ...acc, [table]: { ...(acc[table] ?? {}), [id]: version },
}), snapshot)
