import { parseCsv } from './csv.js'
import { addEmployee } from './employees.js'
import { fail, ok } from './result.js'

export const MAX_IMPORT_ROWS = 1000

export const EMPLOYEE_CSV_HEADER = ['사번', '이름', '부서', '직급', '직무', '입사일', '고용형태', '회사메일', '개인메일']

const toInput = (state, cells) => {
  const [empNo, name, deptName, rank, job, hireDate, employmentType, companyEmail, personalEmail] = cells.map((c) => (c ?? '').trim())
  const dept = state.departments.find((d) => d.name === deptName)
  return { dept, deptName, input: { empNo, name, deptId: dept?.id ?? '', rank, job, hireDate, employmentType, companyEmail, personalEmail } }
}

// 엑셀은 줄 끝에 빈 칸을 붙여 저장하기도 하므로 끝의 빈 칸은 무시한다 (2-0 리뷰 L3)
const withoutTrailingBlanks = (cells) => {
  const last = cells.findLastIndex((c) => c.trim() !== '')
  return cells.slice(0, last + 1).map((c) => c.trim())
}

export const importEmployeesCsv = (state, text, ctx) => {
  const [rawHead, ...rows] = parseCsv(text)
  const head = rawHead && withoutTrailingBlanks(rawHead)
  if (!head || head.join(',') !== EMPLOYEE_CSV_HEADER.join(',')) {
    return fail(`첫 줄은 「${EMPLOYEE_CSV_HEADER.join(',')}」이어야 합니다.`)
  }
  if (rows.length === 0) return fail('등록할 직원이 없습니다.')
  if (rows.length > MAX_IMPORT_ROWS) return fail(`한 번에 ${MAX_IMPORT_ROWS}명까지 등록할 수 있습니다. 파일을 나눠 주세요.`)
  const final = rows.reduce((acc, cells, i) => {
    const line = i + 2
    const { dept, deptName, input } = toInput(acc.state, cells)
    if (!dept) return { ...acc, errors: [...acc.errors, `${line}번째 줄: 부서 「${deptName}」를 찾을 수 없습니다.`] }
    const result = addEmployee(acc.state, input, ctx)
    if (!result.ok) return { ...acc, errors: [...acc.errors, `${line}번째 줄: ${result.error}`] }
    return { ...acc, state: result.state, added: acc.added + 1 }
  }, { state, added: 0, errors: [] })
  return ok(final.state, { added: final.added, errors: final.errors })
}
