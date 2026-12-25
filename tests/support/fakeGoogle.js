import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { createFormApp } from './fakeForms.js'

// 시트 한 장: 2차원 배열. 1행은 머리글. getRange(row, col, rows, cols)는 1부터 센다.
const createSheet = () => {
  const cells = []
  let maxRows = 1000
  const ensure = (r) => {
    while (cells.length < r) cells.push([])
  }
  const range = (row, col, rows = 1, cols = 1) => ({
    setValues: (values) => {
      if (row + values.length - 1 > maxRows) throw new Error('범위 좌표가 시트 크기를 벗어납니다.')
      values.forEach((line, i) => {
        ensure(row + i)
        line.forEach((v, j) => {
          cells[row - 1 + i][col - 1 + j] = v
        })
      })
      return range(row, col, rows, cols)
    },
    getValues: () => Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => cells[row - 1 + i]?.[col - 1 + j] ?? '')),
    setFontWeight: () => range(row, col, rows, cols),
    setNumberFormats: () => range(row, col, rows, cols),
    clearContent: () => {
      for (let i = 0; i < rows; i += 1) cells[row - 1 + i] = []
    },
  })
  return {
    cells,
    getRange: range,
    getLastRow: () => {
      for (let i = cells.length; i > 0; i -= 1) if ((cells[i - 1] || []).some((v) => v !== '' && v !== undefined)) return i
      return 0
    },
    getMaxRows: () => maxRows,
    insertRowsAfter: (_after, count) => {
      maxRows += count
    },
    setFrozenRows: () => {},
  }
}

// HR-WEB Apps Script 파일을 가짜 Google 서비스 위에서 실행한다
// fetch: AI 호출을 대신하는 함수 (url, options) => ({ status, body }). now: 하루 한도 검사용 시각
export const loadAppsScript = ({ properties = {}, tryLock = () => true, fetch = () => { throw new Error('외부 연결 없음') }, clock = { day: '2026-12-25' }, formError = '', mail = {} } = {}) => {
  const { forms, FormApp } = createFormApp(formError)
  const sheets = {}
  const props = { ...properties }
  const logs = []
  const cache = new Map()
  let uuid = 0
  // mail: { quota, error(주소) → 오류 문구 }. 보낸 메일은 mails에 모은다
  const mails = []
  const quota = () => (mail.quota ?? 100) - mails.length
  const context = vm.createContext({
    console: { log: (...args) => logs.push(args.join(' ')), error: (...args) => logs.push(args.join(' ')) },
    JSON,
    FormApp,
    MailApp: {
      getRemainingDailyQuota: () => {
        if (mail.denied) throw new Error('Specified permissions are not sufficient to call MailApp.getRemainingDailyQuota')
        return quota()
      },
      sendEmail: (message) => {
        const error = mail.error?.(message.to)
        if (error) throw new Error(error)
        mails.push({ ...message })
      },
    },
    ScriptApp: { AuthMode: { FULL: 'FULL' }, requireScopes: () => {} },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (key) => props[key] ?? null,
        setProperty: (key, value) => {
          props[key] = String(value)
        },
      }),
    },
    LockService: { getScriptLock: () => ({ tryLock, releaseLock: () => {} }) },
    CacheService: {
      getScriptCache: () => ({
        get: (key) => cache.get(key) ?? null,
        put: (key, value) => { cache.set(key, String(value)) },
        remove: (key) => { cache.delete(key) },
      }),
    },
    UrlFetchApp: {
      fetch: (url, options) => {
        const { status = 200, body = {} } = fetch(url, options)
        return { getResponseCode: () => status, getContentText: () => (typeof body === 'string' ? body : JSON.stringify(body)) }
      },
    },
    Utilities: {
      formatDate: () => clock.day,
      getUuid: () => {
        uuid += 1
        return `uuid-${uuid}-0000-0000`
      },
    },
    SpreadsheetApp: {
      flush: () => {},
      getActiveSpreadsheet: () => ({
        getName: () => '시험 시트',
        getSheetByName: (name) => sheets[name] ?? null,
        insertSheet: (name) => {
          sheets[name] = createSheet()
          return sheets[name]
        },
      }),
    },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (text) => ({ setMimeType: () => ({ text }) }),
    },
  })
  const dir = resolve(dirname(fileURLToPath(import.meta.url)), '../../apps-script')
  for (const file of ['SyncLogic.gs', 'Code.gs', 'Sheet.gs', 'Certificate.gs', 'Survey.gs', 'Mail.gs']) {
    vm.runInContext(readFileSync(resolve(dir, file), 'utf-8'), context)
  }
  const post = (body) => JSON.parse(context.doPost({ postData: { contents: JSON.stringify(body) } }).text)
  return { context, forms, mails, mail, sheets, props, logs, post, cache, clock }
}
