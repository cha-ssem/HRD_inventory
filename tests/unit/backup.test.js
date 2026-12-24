import { describe, expect, it } from 'vitest'
import { exportBackup, isValidState, parseBackup } from '../../src/domain/backup.js'
import { createEmptyState } from '../../src/domain/defaults.js'

describe('백업 (DATA-01)', () => {
  it('빈 상태와 백업 파일을 올바르다고 본다', () => {
    const state = createEmptyState()
    expect(isValidState(state)).toBe(true)
    const parsed = parseBackup(exportBackup(state))
    expect(parsed.ok).toBe(true)
    expect(parsed.state).toEqual(state)
  })

  it('형식이 다른 파일은 거절한다', () => {
    expect(isValidState(null)).toBe(false)
    expect(isValidState({ ...createEmptyState(), employees: 'x' })).toBe(false)
    expect(isValidState({ ...createEmptyState(), version: 99 })).toBe(false)
    expect(isValidState({ ...createEmptyState(), settings: {} })).toBe(false)
    expect(parseBackup('{bad').error).toBe('백업 파일을 읽을 수 없습니다. 이 프로그램에서 내려받은 파일인지 확인해 주세요.')
    expect(parseBackup('{"a":1}').error).toBe('백업 파일을 읽을 수 없습니다. 이 프로그램에서 내려받은 파일인지 확인해 주세요.')
  })
})
