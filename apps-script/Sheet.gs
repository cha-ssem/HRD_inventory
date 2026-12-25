/**
 * 인사관리 구글 시트 연동 - 시트 읽기·쓰기와 요청 처리 (ping, pull, push, replaceAll)
 */

function getTableSheet(name) {
  var ss = SpreadsheetApp.getActiveSpreadsheet()
  var sheet = ss.getSheetByName(name)
  if (!sheet) {
    sheet = ss.insertSheet(name)
    sheet.getRange(1, 1, 1, COLUMNS.length).setValues([COLUMNS]).setFontWeight('bold')
    sheet.setFrozenRows(1)
  }
  return sheet
}

// 행 목록: [{ id, rev, updatedAt, summary, data, row(시트 행 번호) }]
function readTable(name) {
  var sheet = getTableSheet(name)
  var total = Math.max(0, sheet.getLastRow() - 1)
  if (total === 0) return { sheet: sheet, rows: [] }
  var values = sheet.getRange(2, 1, total, COLUMNS.length).getValues()
  var rows = values.map(function (v, i) {
    return { id: String(v[0]), rev: Number(v[1]) || 0, updatedAt: String(v[2]), summary: String(v[3]), data: String(v[4]), row: i + 2 }
  }).filter(function (r) {
    return r.id !== '' && r.id !== 'null'
  })
  return { sheet: sheet, rows: rows }
}

// 숫자·날짜로 바뀌지 않도록 변경 번호만 숫자, 나머지는 글자 서식으로 쓴다
function writeBlock(sheet, startRow, lines) {
  if (lines.length === 0) return
  var needed = startRow + lines.length - 1
  var maxRows = sheet.getMaxRows()
  if (needed > maxRows) sheet.insertRowsAfter(maxRows, needed - maxRows)
  var format = ['@', '0', '@', '@', '@']
  var range = sheet.getRange(startRow, 1, lines.length, COLUMNS.length)
  range.setNumberFormats(lines.map(function () {
    return format
  }))
  range.setValues(lines)
}

function toLine(item, rev, record) {
  return [item.id, rev, item.version, summaryOf(record), item.data]
}

function parseData(row) {
  try {
    return JSON.parse(row.data)
  } catch (e) {
    return null
  }
}

function handlePing(req, props) {
  var counts = {}
  var total = 0
  TABLES.forEach(function (name) {
    counts[name] = readTable(name).rows.length
    total += counts[name]
  })
  return { ok: true, dataVersion: getDataVersion(props), revision: getRevision(props), counts: counts, total: total, sheet: SpreadsheetApp.getActiveSpreadsheet().getName() }
}

// since 이후에 바뀐 기록. 읽는 사이 다른 기기가 쓸 수 있으므로 돌려줄 변경 번호는 읽기 전에 정한다.
function handlePull(req, props) {
  var revision = getRevision(props)
  var since = Number(req.since) || 0
  var all = []
  TABLES.forEach(function (name) {
    readTable(name).rows.forEach(function (row) {
      all.push({ table: name, rev: row.rev, row: row })
    })
  })
  var picked = selectSince(all, since, MAX_PULL_RECORDS)
  var records = {}
  var broken = 0
  picked.rows.forEach(function (item) {
    var record = parseData(item.row)
    if (!record) {
      broken += 1
      return
    }
    records[item.table] = (records[item.table] || []).concat([record])
  })
  return { ok: true, dataVersion: getDataVersion(props), records: records, broken: broken, more: picked.more, revision: picked.more ? picked.lastRev : revision }
}

// 표 하나에 들어온 기록을 한 번에 쓴다: 고친 행은 그 범위만, 새 행은 끝에 이어서
function pushTable(name, incoming, rev, out, bases) {
  var table = readTable(name)
  var byId = {}
  table.rows.forEach(function (row) {
    byId[row.id] = row
  })
  var updates = []
  var inserts = []
  incoming.forEach(function (record) {
    var item = checkIncoming(record)
    if (!item.ok) {
      out.rejected.push({ table: name, id: record && record.id, reason: item.reason })
      return
    }
    var decision = decideWrite(byId[item.id], item, baseOf(bases, item.id))
    if (decision === 'stale') {
      out.stale.push({ table: name, record: parseData(byId[item.id]) })
      return
    }
    out.accepted.push({ table: name, id: item.id, version: item.version })
    if (decision === 'same') return
    var line = toLine(item, rev, record)
    if (decision === 'update') updates.push({ row: byId[item.id].row, line: line })
    else inserts.push(line)
    byId[item.id] = { id: item.id, updatedAt: item.version, data: item.data, row: -1 }
  })
  writeUpdates(table.sheet, updates)
  writeBlock(table.sheet, table.sheet.getLastRow() + 1, inserts)
  return updates.length + inserts.length
}

function writeUpdates(sheet, updates) {
  if (updates.length === 0) return
  var first = Math.min.apply(null, updates.map(function (u) { return u.row }))
  var last = Math.max.apply(null, updates.map(function (u) { return u.row }))
  var block = sheet.getRange(first, 1, last - first + 1, COLUMNS.length).getValues()
  updates.forEach(function (u) {
    block[u.row - first] = u.line
  })
  writeBlock(sheet, first, block)
}

function countRecords(records) {
  return Object.keys(records).reduce(function (sum, name) {
    return sum + (Array.isArray(records[name]) ? records[name].length : 0)
  }, 0)
}

function handlePush(req, props) {
  var records = req.records && typeof req.records === 'object' ? req.records : {}
  var unknown = Object.keys(records).filter(function (name) { return !isTable(name) })
  if (unknown.length) return fail('BAD_REQUEST', '알 수 없는 표입니다: ' + unknown.join(', '))
  if (countRecords(records) > MAX_PUSH_RECORDS) return fail('BAD_REQUEST', '한 번에 ' + MAX_PUSH_RECORDS + '건까지 보낼 수 있습니다.')
  if (req.dataVersion && req.dataVersion !== getDataVersion(props)) return fail('DATA_VERSION', '시트 데이터가 다른 PC에서 전체 교체되었습니다. 다시 연결해 주세요.')
  var rev = getRevision(props) + 1
  var out = { accepted: [], stale: [], rejected: [] }
  var written = 0
  TABLES.forEach(function (name) {
    var bases = req.bases && typeof req.bases === 'object' ? req.bases[name] : undefined
    if (Array.isArray(records[name]) && records[name].length) written += pushTable(name, records[name], rev, out, bases)
  })
  if (written > 0) props.setProperty('REVISION', String(rev))
  return { ok: true, dataVersion: getDataVersion(props), revision: getRevision(props), accepted: out.accepted, stale: out.stale, rejected: out.rejected }
}

// 시트의 모든 기록을 지우고 새 데이터 묶음 이름을 정한다. 이후 프로그램이 자기 데이터를 다시 올린다.
function handleReplaceAll(req, props) {
  TABLES.forEach(function (name) {
    var sheet = getTableSheet(name)
    var total = Math.max(0, sheet.getLastRow() - 1)
    if (total > 0) sheet.getRange(2, 1, total, COLUMNS.length).clearContent()
  })
  var version = Utilities.getUuid()
  props.setProperty('DATA_VERSION', version)
  bumpRevision(props)
  return { ok: true, dataVersion: version, revision: getRevision(props) }
}
