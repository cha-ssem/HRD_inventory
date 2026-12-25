// 시트와 한 번 맞추기: 확인(ping) → 처음 연결 처리 → 받기(pull) → 보내기(push)
// meta: { dataVersion, revision, snapshot } — 이 PC가 마지막으로 맞춘 시트 상태. saveMeta로 단계마다 저장한다.
import { fail, ok } from '../domain/result.js'
import { changedRecords, countRecords, isLocalEmpty, LIST_TABLES, markSent, mergeRemote, takeBatch } from './records.js'

const BATCH_SIZE = 500
const MAX_ROUNDS = 200
const CONFLICT_NOT_SAVED = '저장 공간이 부족해 다른 PC와 겹친 기록을 보관하지 못했습니다. 이 PC 내용은 그대로 두고 맞추기를 멈췄습니다. 설정에 겹친 기록이 있으면 먼저 처리하고, 없으면 관리자에게 알려 주세요.'

const OLD_SCRIPT = 'Apps Script를 「새 버전」으로 배포하면 보냅니다.'

// 이 프로그램이 아는 표. 표가 늘기 전의 화면은 새 표의 기록을 건너뛰고 받은 위치만 올렸을 수 있다
const KNOWN_TABLES = LIST_TABLES.join(',')

const fresh = (dataVersion, revision) => ({ dataVersion, revision, snapshot: {}, tables: KNOWN_TABLES })

// 표가 늘었으면 처음부터 한 번 다시 받는다. 이미 맞춘 기록은 snapshot으로 알아보므로 바뀌지 않는다
const withKnownTables = (meta) => (meta.tables === KNOWN_TABLES ? meta : { ...meta, revision: 0, tables: KNOWN_TABLES })

// 받은 기록을 화면 상태에 넣는다. 새로 받을 것이 없으면 저장·화면을 건드리지 않는다.
// 받을 것이 있으면 store.apply 안에서 다시 합쳐서, 그 사이 사용자가 입력한 내용을 덮지 않는다.
// 겹친 기록은 화면을 시트 내용으로 바꾸기 전에 먼저 보관한다. 보관하지 못하면 아무것도 바꾸지 않는다.
const applyRemote = ({ store, onConflicts }, meta, records, options) => {
  const preview = mergeRemote(store.getState(), meta.snapshot, records, options)
  if (!preview.ok) return preview
  if (preview.taken === 0 && !options.adopt) return { ok: true, snapshot: preview.snapshot, taken: 0, conflicts: [] }
  const box = { merged: null }
  const result = store.apply((state) => {
    box.merged = mergeRemote(state, meta.snapshot, records, options)
    if (!box.merged.ok) return box.merged
    const kept = box.merged.conflicts.length === 0 || onConflicts(box.merged.conflicts)
    return kept ? ok(box.merged.state) : { ...fail(CONFLICT_NOT_SAVED), code: 'CONFLICT_NOT_SAVED' }
  })
  if (!result.ok) return result
  return { ok: true, snapshot: box.merged.snapshot, taken: box.merged.taken, conflicts: box.merged.conflicts }
}

const hasRecords = (records) => Object.values(records ?? {}).some((list) => list.length > 0)

const pullAll = async (ctx, adopt) => {
  const state = { meta: ctx.meta, taken: 0, first: adopt, conflicts: [] }
  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    const res = await ctx.client.request('pull', { since: state.meta.revision })
    if (!res.ok) return res
    if (hasRecords(res.records) || state.first) {
      const applied = applyRemote(ctx, state.meta, res.records ?? {}, { adopt: state.first })
      if (!applied.ok) return applied
      state.meta = { ...state.meta, snapshot: applied.snapshot }
      state.taken += applied.taken
      state.conflicts = [...state.conflicts, ...applied.conflicts]
      state.first = false
    }
    state.meta = { ...state.meta, revision: res.revision }
    ctx.saveMeta(state.meta)
    if (!res.more) return { ok: true, meta: state.meta, taken: state.taken, conflicts: state.conflicts }
  }
  return { ok: false, code: 'TOO_MANY', error: '받을 기록이 너무 많습니다. 잠시 후 다시 맞춰 주세요.' }
}

// 기록마다 이 PC가 마지막으로 맞춘 판을 함께 보낸다. 시트가 그 사이 바뀌었으면 덮어쓰지 않는다 (Step 2-3)
const basesOf = (batch, snapshot) => Object.fromEntries(Object.entries(batch).map(([table, list]) =>
  [table, Object.fromEntries(list.filter((r) => snapshot[table]?.[r.id] !== undefined).map((r) => [r.id, snapshot[table][r.id]]))]))

const pushOnce = async (ctx, meta, batch) => {
  const res = await ctx.client.request('push', { records: batch, bases: basesOf(batch, meta.snapshot), dataVersion: meta.dataVersion })
  if (!res.ok) return res
  const sent = { ...meta, snapshot: markSent(meta.snapshot, res.accepted) }
  if (res.stale.length === 0) return { ok: true, meta: sent, res, conflicts: [] }
  const staleTables = res.stale.reduce((acc, { table, record }) => ({ ...acc, [table]: [...(acc[table] ?? []), record] }), {})
  const applied = applyRemote(ctx, sent, staleTables, {})
  return applied.ok ? { ok: true, meta: { ...sent, snapshot: applied.snapshot }, res, conflicts: applied.conflicts } : applied
}

// Apps Script를 새 버전으로 배포하기 전이면 새로 생긴 표를 모른다. 섞어 보내면 전체가 거절되므로 그 표만 남겨 둔다
const unknownRecords = (state, snapshot, counts) => (counts
  ? Object.entries(changedRecords(state, snapshot)).filter(([table]) => !(table in counts))
    .flatMap(([table, list]) => list.map((r) => ({ table, id: r.id, reason: OLD_SCRIPT })))
  : [])

const pushAll = async (ctx, startMeta, counts) => {
  const state = { meta: startMeta, pushed: 0, rejected: unknownRecords(ctx.store.getState(), startMeta.snapshot, counts), conflicts: [] }
  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    const changes = changedRecords(ctx.store.getState(), state.meta.snapshot)
    const rejectedIds = new Set(state.rejected.map((r) => `${r.table}:${r.id}`))
    const pending = Object.fromEntries(Object.entries(changes)
      .map(([t, list]) => [t, list.filter((r) => !rejectedIds.has(`${t}:${r.id}`))]).filter(([, list]) => list.length))
    if (countRecords(pending) === 0) return { ok: true, meta: state.meta, pushed: state.pushed, rejected: state.rejected, conflicts: state.conflicts }
    const once = await pushOnce(ctx, state.meta, takeBatch(pending, BATCH_SIZE))
    if (!once.ok) return once
    const progress = once.res.accepted.length + once.res.stale.length + once.res.rejected.length
    if (progress === 0) return { ok: false, code: 'NO_PROGRESS', error: '시트가 기록을 받지 않았습니다. Apps Script 배포가 최신인지 확인해 주세요.' }
    // 받은 위치(revision)는 받기에서만 올린다. 보내는 사이 다른 PC가 쓴 기록을 건너뛰지 않도록
    state.meta = once.meta
    state.pushed += once.res.accepted.length
    state.rejected = [...state.rejected, ...once.res.rejected]
    state.conflicts = [...state.conflicts, ...once.conflicts]
    ctx.saveMeta(state.meta)
  }
  return { ok: false, code: 'TOO_MANY', error: '보낼 기록이 너무 많습니다. 잠시 후 다시 맞춰 주세요.' }
}

// 처음 연결(또는 시트가 전체 교체됨): 어느 쪽 데이터를 쓸지 정한다
const firstConnect = async (ctx, ping) => {
  const localEmpty = isLocalEmpty(ctx.store.getState())
  if (ping.total === 0 || ctx.mode === 'upload') {
    if (ping.total === 0) return { ok: true, meta: fresh(ping.dataVersion, ping.revision), adopt: false }
    const replaced = await ctx.client.request('replaceAll')
    return replaced.ok ? { ok: true, meta: fresh(replaced.dataVersion, replaced.revision), adopt: false } : replaced
  }
  if (localEmpty || ctx.mode === 'adopt') return { ok: true, meta: fresh(ping.dataVersion, 0), adopt: true }
  return { ok: false, code: 'NEEDS_CHOICE', counts: ping.counts, total: ping.total, error: '시트와 이 PC에 모두 데이터가 있습니다. 어느 쪽 데이터를 쓸지 골라 주세요.' }
}

// mode: 'auto'(기본) · 'adopt'(시트 데이터 받기) · 'upload'(이 PC 데이터로 시트 바꾸기)
// onConflicts: 겹친 기록을 보관하고 성공 여부(true/false)를 돌려준다. false면 이 PC 내용을 그대로 두고 멈춘다
export const runSync = async ({ client, store, meta, saveMeta, mode = 'auto', onConflicts = () => true }) => {
  const ctx = { client, store, saveMeta, mode, onConflicts }
  const ping = await client.request('ping')
  if (!ping.ok) return ping
  const start = meta?.dataVersion === ping.dataVersion ? { ok: true, meta: withKnownTables(meta), adopt: false } : await firstConnect(ctx, ping)
  if (!start.ok) return start
  saveMeta(start.meta)
  const pulled = await pullAll({ ...ctx, meta: start.meta }, start.adopt)
  if (!pulled.ok) return pulled
  const pushed = await pushAll(ctx, pulled.meta, ping.counts)
  if (!pushed.ok) return pushed
  return { ok: true, received: pulled.taken, sent: pushed.pushed, rejected: pushed.rejected, conflicts: [...pulled.conflicts, ...pushed.conflicts], total: ping.total }
}
