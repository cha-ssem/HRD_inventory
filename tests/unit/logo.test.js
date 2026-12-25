// 회사 로고 (src/domain/logo.js): 형식, 크기, 시트와 주고받기
import { describe, expect, it } from 'vitest'
import { buildSampleState } from '../../src/data/sampleData.js'
import { parseBackup } from '../../src/domain/backup.js'
import { createIssuance } from '../../src/domain/issuances.js'
import { logoOf, MAX_LOGO_LENGTH, updateLogo } from '../../src/domain/logo.js'
import { stateProblem } from '../../src/domain/stateSchema.js'
import { applyRecord, toTables } from '../../src/sync/records.js'
import { runSync } from '../../src/sync/syncRun.js'
import { createPc, createSheetServer } from '../support/twoPcs.js'
import { baseState, makeCtx } from './helpers.js'

const TODAY = '2026-12-25'
const LOGO = 'data:image/png;base64,iVBORw0KGgo='
const sync = (server, pc) => runSync({ client: server.client, store: pc.store, meta: pc.metaBox.meta, saveMeta: pc.saveMeta })

describe('회사 로고', () => {
  it('넣고 지울 수 있고, 다른 설정은 그대로다', () => {
    const { state } = updateLogo(baseState(), LOGO, makeCtx())
    expect(logoOf(state)).toBe(LOGO)
    expect(state.settings.annualLeaveRule).toEqual(baseState().settings.annualLeaveRule)
    expect(logoOf(updateLogo(state, '', makeCtx()).state)).toBe('')
    expect(logoOf(baseState())).toBe('')
  })
  it('PNG·JPG 그림만, 시트 한 칸에 들어가는 크기까지만 받는다', () => {
    for (const bad of ['https://example.com/a.png', 'data:image/svg+xml;base64,AAAA', 'data:text/html;base64,AAAA', 'data:image/png;base64,"><b>']) {
      expect(updateLogo(baseState(), bad, makeCtx()).ok).toBe(false)
    }
    expect(updateLogo(baseState(), `data:image/png;base64,${'A'.repeat(MAX_LOGO_LENGTH)}`, makeCtx()).error).toMatch(/큽니다/)
  })
  it('저장 데이터와 백업의 로고 형식을 검사하고, 로고가 없는 예전 백업도 받는다', () => {
    const { state } = updateLogo(baseState(), LOGO, makeCtx())
    expect(parseBackup(JSON.stringify(state)).state.settings.logo).toBe(LOGO)
    expect(stateProblem(baseState())).toBe('')
    expect(stateProblem({ ...state, settings: { ...state.settings, logo: 'https://example.com/a.png' } })).toMatch(/로고/)
  })
  it('증명서 발급 기록에는 로고를 남기지 않는다', () => {
    const { state } = updateLogo(buildSampleState(TODAY), LOGO, makeCtx())
    const issued = createIssuance(state, { employeeId: state.employees[0].id, type: '재직증명서', items: [] }, TODAY, makeCtx())
    expect(JSON.stringify(issued.value)).not.toContain('base64')
  })
  it('가장 큰 로고도 시트로 가고, 지우면 다른 PC에서도 지워진다', async () => {
    const server = createSheetServer()
    const [a, b] = [createPc('a'), createPc('b')]
    a.store.replace(buildSampleState(TODAY))
    const big = LOGO.replace('iVBORw0KGgo=', 'A'.repeat(MAX_LOGO_LENGTH - LOGO.length))
    a.store.apply((s, ctx) => updateLogo(s, big, ctx))
    expect(await sync(server, a)).toMatchObject({ ok: true, rejected: [] })
    await sync(server, b)
    expect(logoOf(b.store.getState())).toBe(big)
    a.store.apply((s, ctx) => updateLogo(s, '', ctx))
    await sync(server, a)
    await sync(server, b)
    expect(logoOf(b.store.getState())).toBe('')
  })
  it('로고를 모르는 예전 화면이 설정을 보내도 로고는 남는다', () => {
    const { state } = updateLogo(baseState(), LOGO, makeCtx())
    const [{ logo, ...old }] = toTables(state).settings
    expect(logo).toBe(LOGO)
    expect(logoOf(applyRecord(state, 'settings', old))).toBe(LOGO)
  })
})
