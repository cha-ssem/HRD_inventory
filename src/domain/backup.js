import { fillNewLists } from './defaults.js'
import { stateProblem } from './stateSchema.js'
import { fail, ok } from './result.js'

export const isValidState = (state) => stateProblem(state) === ''

export const exportBackup = (state) => JSON.stringify(state, null, 2)

const BAD_FILE = '백업 파일을 읽을 수 없습니다. 이 프로그램에서 내려받은 파일인지 확인해 주세요.'

export const parseBackup = (text) => {
  try {
    const data = JSON.parse(text)
    const problem = stateProblem(data)
    if (problem === '데이터 형식이 아닙니다.' || problem === '데이터 형식 번호(version)가 다릅니다.') return fail(BAD_FILE)
    return problem ? fail(`백업 파일을 불러올 수 없습니다. ${problem}`) : ok(fillNewLists(data))
  } catch {
    return fail(BAD_FILE)
  }
}
