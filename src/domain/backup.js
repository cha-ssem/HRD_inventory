import { STATE_VERSION } from './defaults.js'
import { fail, ok } from './result.js'

const LIST_KEYS = ['departments', 'ranks', 'employees', 'courses', 'enrollments', 'attendance', 'leaves', 'leaveTypes', 'competencies', 'cycles', 'reviews']

export const isValidState = (state) =>
  Boolean(state)
  && typeof state === 'object'
  && state.version === STATE_VERSION
  && LIST_KEYS.every((key) => Array.isArray(state[key]))
  && typeof state.settings?.annualLeaveRule === 'object'
  && state.settings.annualLeaveRule !== null

export const exportBackup = (state) => JSON.stringify(state, null, 2)

const BAD_FILE = '백업 파일을 읽을 수 없습니다. 이 프로그램에서 내려받은 파일인지 확인해 주세요.'

export const parseBackup = (text) => {
  try {
    const data = JSON.parse(text)
    return isValidState(data) ? ok(data) : fail(BAD_FILE)
  } catch {
    return fail(BAD_FILE)
  }
}
