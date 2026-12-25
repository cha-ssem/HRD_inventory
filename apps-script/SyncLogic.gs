/**
 * 인사관리 구글 시트 연동 - 시트와 무관한 규칙 (검사에서 그대로 불러 쓴다)
 * 기록 1건 = 시트 1행: 번호(id) · 변경 번호(rev) · 고친 시각(updatedAt) · 요약(사람이 보는 칸) · 내용(data, JSON)
 */

var TABLES = ['employees', 'departments', 'courses', 'enrollments', 'attendance', 'leaves', 'leaveTypes', 'competencies', 'cycles', 'reviews', 'issuances', 'surveys', 'settings']
var COLUMNS = ['id', 'rev', 'updatedAt', 'summary', 'data']
var MAX_PUSH_RECORDS = 500
var MAX_PULL_RECORDS = 3000
var MAX_DATA_LENGTH = 45000
var MAX_ID_LENGTH = 100

function parseRequest(body) {
  var data
  try {
    data = JSON.parse(body)
  } catch (e) {
    return { ok: false, error: '요청 형식이 JSON이 아닙니다.' }
  }
  if (!data || typeof data.action !== 'string') return { ok: false, error: 'action이 없습니다.' }
  return { ok: true, value: data }
}

// 길이가 같으면 끝까지 비교해서 응답 시간으로 접속 키를 추측하기 어렵게 한다
function checkToken(provided, expected) {
  if (!expected || typeof provided !== 'string' || provided.length !== String(expected).length) return false
  var diff = 0
  for (var i = 0; i < provided.length; i += 1) diff |= provided.charCodeAt(i) ^ String(expected).charCodeAt(i)
  return diff === 0
}

function isTable(name) {
  return TABLES.indexOf(name) >= 0
}

function versionOf(record) {
  return String(record.updatedAt || record.createdAt || '')
}

// 시트 사람이 알아볼 수 있게 남기는 요약 (프로그램은 읽지 않는다)
function summaryOf(record) {
  var parts = [record.empNo, record.name, record.title, record.date, record.startDate, record.type, record.number].filter(function (v) {
    return typeof v === 'string' && v
  })
  return parts.join(' ').slice(0, 100)
}

// 들어온 기록 하나를 검사한다. 통과하면 { ok, id, version, data(JSON 글자) }
function checkIncoming(record) {
  if (!record || typeof record !== 'object') return { ok: false, reason: '기록 형식이 아닙니다.' }
  if (typeof record.id !== 'string' || !record.id || record.id.length > MAX_ID_LENGTH) return { ok: false, reason: '번호(id)가 없습니다.' }
  var data = JSON.stringify(record)
  if (data.length > MAX_DATA_LENGTH) return { ok: false, reason: '기록이 너무 깁니다.' }
  return { ok: true, id: record.id, version: versionOf(record), data: data }
}

// 같은 번호의 행이 있을 때 쓸지 정한다. 내용이 같으면 쓰지 않는다(same).
// base(보낸 PC가 마지막으로 본 판)가 오면: 시트의 판이 그것과 다르면 다른 PC가 먼저 고친 것이므로 덮어쓰지 않는다(stale). (Step 2-3)
// base가 없으면(예전 프로그램): 시트 쪽이 더 최근에 고쳐졌을 때만 덮어쓰지 않는다.
function decideWrite(existing, incoming, base) {
  if (!existing) return 'insert'
  if (existing.data === incoming.data) return 'same'
  if (typeof base === 'string') return String(existing.updatedAt) === base ? 'update' : 'stale'
  return String(existing.updatedAt) > incoming.version ? 'stale' : 'update'
}

// 표 하나의 base 목록에서 번호 하나의 판. 새 기록은 ''
function baseOf(bases, id) {
  if (!bases || typeof bases !== 'object') return undefined
  return Object.prototype.hasOwnProperty.call(bases, id) ? String(bases[id]) : ''
}

// 변경 번호(rev)가 since보다 큰 행을 오래된 순으로. 한도를 넘으면 같은 변경 번호 묶음이 끝나는 곳에서 자른다.
function selectSince(rows, since, limit) {
  var picked = rows.filter(function (r) {
    return Number(r.rev) > since
  }).sort(function (a, b) {
    return Number(a.rev) - Number(b.rev)
  })
  if (picked.length <= limit) return { rows: picked, more: false }
  var lastRev = Number(picked[limit - 1].rev)
  var cut = picked.filter(function (r) {
    return Number(r.rev) <= lastRev
  })
  return { rows: cut, more: true, lastRev: lastRev }
}
