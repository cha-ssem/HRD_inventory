// 이미 등록된 직원의 메일을 CSV로 한꺼번에 채운다. 메일 말고 다른 정보는 바꾸지 않는다
import { parseCsv, unquoteFormula } from './csv.js'
import { emailProblem } from './email.js'
import { isEmployed } from './employees.js'
import { clean, fail, ok } from './result.js'

export const EMAIL_CSV_HEADER = ['사번', '이름', '회사메일', '개인메일']
export const MAX_EMAIL_ROWS = 1000

export const emailCsvRows = (state) => [EMAIL_CSV_HEADER, ...state.employees.filter(isEmployed)
  .toSorted((a, b) => a.empNo.localeCompare(b.empNo)).map((e) => [e.empNo, e.name, e.companyEmail ?? '', e.personalEmail ?? ''])]

const mailsOf = (emp) => ({ companyEmail: clean(emp.companyEmail), personalEmail: clean(emp.personalEmail) })
const sameName = (a, b) => a.replace(/\s/g, '') === b.replace(/\s/g, '')

// 엑셀은 0012 같은 사번의 앞 0을 지운다. 숫자로 같은 직원이 한 명뿐이면 그 사람으로 본다(이름은 따로 확인한다)
const findByNumber = (employees, empNo) => {
  const exact = employees.find((e) => e.empNo.toLowerCase() === empNo.toLowerCase())
  if (exact || !/^\d+$/.test(empNo)) return exact
  const near = employees.filter((e) => /^\d+$/.test(e.empNo) && Number(e.empNo) === Number(empNo))
  return near.length === 1 ? near[0] : undefined
}

const rowProblem = (emp, { empNo, name }, after) => {
  if (!empNo) return '사번이 비어 있습니다.'
  if (!emp) return `사번 ${empNo}인 직원이 없습니다.`
  if (!sameName(emp.name, name)) return `사번 ${empNo}의 이름은 ${emp.name}인데 파일에는 「${name}」(으)로 적혀 있습니다.`
  if (!isEmployed(emp)) return `${emp.name} 님은 퇴사한 직원입니다.`
  return emailProblem(after, emp)
}

// 빈칸은 「그대로 두기」
const readRow = (state, cells, line) => {
  const [empNo = '', name = '', companyEmail = '', personalEmail = ''] = cells.map((c) => unquoteFormula(c.trim()))
  const emp = findByNumber(state.employees, empNo)
  const before = emp ? mailsOf(emp) : { companyEmail: '', personalEmail: '' }
  const after = { companyEmail: companyEmail || before.companyEmail, personalEmail: personalEmail || before.personalEmail }
  const same = after.companyEmail === before.companyEmail && after.personalEmail === before.personalEmail
  // 바꿀 것이 없는 줄은 메일이 비어 있어도 잘못이 아니다
  const problem = rowProblem(emp, { empNo, name }, after)
  const ignore = same && problem && emp && isEmployed(emp) && sameName(emp.name, name)
  return { line, id: emp?.id, empNo: emp?.empNo ?? empNo, name: emp?.name ?? name, before, after, same, problem: ignore ? '' : problem }
}

const markRepeated = (rows) => rows.map((row) => (row.id && !row.problem && rows.some((r) => r !== row && r.id === row.id)
  ? { ...row, problem: `사번 ${row.empNo}이 파일에 두 번 넘게 나옵니다.` } : row))

// 파일 전체를 반영한 결과로 겹침을 본다(서로 맞바꾸기 가능). 한 줄을 빼면 그 사람의 예전 주소가 되살아나므로 더 뺄 것이 없을 때까지 되풀이한다
const markOverlaps = (state, rows) => {
  const changes = new Map(rows.filter((r) => !r.problem && !r.same).map((r) => [r.id, r]))
  const finals = state.employees.filter(isEmployed).map((e) => ({ id: e.id, name: e.name, empNo: e.empNo, mail: (changes.get(e.id)?.after ?? mailsOf(e)).companyEmail.toLowerCase() }))
  const next = rows.map((row) => {
    if (!changes.has(row.id) || row.problem || row.after.companyEmail === row.before.companyEmail) return row
    const other = finals.find((f) => f.id !== row.id && f.mail === row.after.companyEmail.toLowerCase())
    return other ? { ...row, problem: `회사메일 ${row.after.companyEmail}이 ${other.name}(${other.empNo}) 님과 겹칩니다.` } : row
  })
  return next.some((row, i) => row !== rows[i]) ? markOverlaps(state, next) : next
}

const headerOf = (cells = []) => cells.map((c) => c.trim()).join(',').replace(/,+$/, '')

// 저장하지 않고 무엇이 바뀌는지만 본다
export const planEmails = (state, text) => {
  const [head, ...lines] = parseCsv(text)
  if (headerOf(head) !== EMAIL_CSV_HEADER.join(',')) return fail(`첫 줄은 「${EMAIL_CSV_HEADER.join(',')}」이어야 합니다. [명단 내려받기]로 받은 파일을 써 주세요.`)
  if (!lines.length) return fail('파일에 직원이 없습니다.')
  if (lines.length > MAX_EMAIL_ROWS) return fail(`한 번에 ${MAX_EMAIL_ROWS}명까지 넣을 수 있습니다. 파일을 나눠 주세요.`)
  const rows = markOverlaps(state, markRepeated(lines.map((cells, i) => readRow(state, cells, i + 2))))
  return {
    ok: true,
    value: {
      changes: rows.filter((r) => !r.problem && !r.same).map(({ id, empNo, name, before, after }) => ({ id, empNo, name, before, after })),
      same: rows.filter((r) => !r.problem && r.same).length,
      errors: rows.filter((r) => r.problem).map((r) => `${r.line}번째 줄: ${r.problem}`),
    },
  }
}

// shown: 미리보기에서 본 변경. 그사이 직원 정보가 바뀌어 결과가 달라지면 저장하지 않는다
export const saveEmails = (state, text, shown, ctx) => {
  const plan = planEmails(state, text)
  if (!plan.ok) return plan
  const { changes } = plan.value
  if (!changes.length) return fail('바꿀 메일이 없습니다.')
  if (JSON.stringify(changes) !== JSON.stringify(shown)) return fail('그사이 직원 정보가 바뀌었습니다. 미리보기를 다시 확인해 주세요.')
  const at = ctx.now()
  const byId = new Map(changes.map((c) => [c.id, c.after]))
  return ok({ ...state, employees: state.employees.map((e) => (byId.has(e.id) ? { ...e, ...byId.get(e.id), updatedAt: at } : e)) }, changes.length)
}
