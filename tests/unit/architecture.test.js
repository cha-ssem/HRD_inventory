// 시스템 아키텍처 문서가 실제 코드와 어긋나지 않는지
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import * as doc from '../../src/data/architecture.js'
import { STORAGE_KEY } from '../../src/data/storage.js'
import { SYNC_CONFLICTS_KEY, SYNC_KEY, SYNC_STATUS_KEY } from '../../src/sync/engine.js'

const at = (path) => new URL(`../../${path}`, import.meta.url)
const code = (path) => readFileSync(at(path), 'utf8')
const numberOf = (path, name) => Number(code(path).match(new RegExp(`${name} = ([\\d_]+)`))[1].replace(/_/g, ''))

describe('시스템 아키텍처 문서', () => {
  it('데이터 지도의 시트 탭이 Apps Script의 목록과 같다', () => {
    const [, list] = code('apps-script/SyncLogic.gs').match(/var TABLES = \[(.*?)\]/s)
    expect(doc.DATA_MAP.flatMap((row) => row.tabs).toSorted()).toEqual(list.match(/\w+/g).toSorted())
  })

  it('데이터 지도의 저장소 키가 프로그램이 쓰는 키와 같다', () => {
    const [, issuer] = code('src/data/issuerPref.js').match(/KEY = '(.*?)'/)
    expect([...new Set(doc.DATA_MAP.map((row) => row.key))].toSorted()).toEqual([STORAGE_KEY, SYNC_KEY, SYNC_STATUS_KEY, SYNC_CONFLICTS_KEY, issuer].toSorted())
  })

  it('요청 이름과 서버 파일이 Apps Script와 같다', () => {
    const [, handlers] = code('apps-script/Code.gs').match(/var handlers = \{(.*?)\}/s)
    expect(doc.ACTIONS).toEqual([...handlers.matchAll(/(\w+): handle/g)].map(([, name]) => name))
    expect(doc.SCRIPT_FILES.toSorted()).toEqual(readdirSync(at('apps-script')).filter((f) => f.endsWith('.gs')).map((f) => f.replace('.gs', '')).toSorted())
  })

  it('AI 모델, 하루 한도, 맞추는 간격, 한 번에 보내는 건수가 코드와 같다', () => {
    expect(doc.AI_MODEL_ID).toBe(code('apps-script/Certificate.gs').match(/AI_MODEL = '(.*?)'/)[1])
    expect(doc.AI_DAILY_LIMIT).toBe(numberOf('apps-script/Certificate.gs', 'CERT_DAILY_LIMIT'))
    expect(doc.SYNC_TIMES.afterInputSeconds * 1000).toBe(numberOf('src/sync/engine.js', 'DEBOUNCE_MS'))
    expect(doc.SYNC_TIMES.everySeconds * 1000).toBe(numberOf('src/sync/engine.js', 'INTERVAL_MS'))
    expect(doc.PUSH_BATCH).toBe(numberOf('src/sync/syncRun.js', 'BATCH_SIZE'))
  })

  it('코드 구조에 적은 폴더가 모두 있다', () => {
    expect(doc.CODE_TREE.flatMap(([path]) => path.split(' · ')).filter((path) => !existsSync(at(path)))).toEqual([])
  })
})
