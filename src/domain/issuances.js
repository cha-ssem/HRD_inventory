// 증명서 발급과 발급 대장. 발급 당시 내용(content)을 함께 남겨, 나중에 부서나 직급이 바뀌어도 그대로 다시 인쇄한다.
// 생년월일과 주소는 인쇄할 때만 쓰고 여기에 저장하지 않는다.
import { companyOf, companyProblem } from './company.js'
import { yearOf } from './dates.js'
import { findEmployee } from './employees.js'
import { departmentName } from './organization.js'
import { clean, fail, ok, replaceById } from './result.js'

export const EMPLOYMENT = '재직증명서'
export const CAREER = '경력증명서'
export const RETIREMENT = '퇴직증명서'
export const ISSUE_TYPES = [EMPLOYMENT, CAREER, RETIREMENT]

// 근로자가 요구한 사항만 적도록 넣고 뺄 수 있는 항목 (근로기준법 제39조)
export const ISSUE_ITEMS = [['dept', '소속'], ['rank', '직급'], ['job', '담당 업무'], ['employmentType', '고용 형태']]

const DEFAULT_ITEMS = { [EMPLOYMENT]: ['dept', 'rank'], [CAREER]: ['dept', 'rank', 'job'], [RETIREMENT]: [] }
const MAX_TEXT = 50

export const defaultItems = (type) => DEFAULT_ITEMS[type] ?? []

// 퇴사일이 아직 오지 않았으면 재직 중이다
const hasLeft = (emp, today) => emp.status === '퇴사' && Boolean(emp.leaveDate) && emp.leaveDate <= today

export const availableTypes = (emp, today) => {
  if (emp.hireDate > today) return []
  return hasLeft(emp, today) ? [CAREER, RETIREMENT] : [EMPLOYMENT, CAREER]
}

const contentOf = (state, emp, items, today) => {
  const values = { dept: departmentName(state, emp.deptId), rank: emp.rank, job: emp.job ?? '', employmentType: emp.employmentType ?? '' }
  const chosen = ISSUE_ITEMS.filter(([key]) => items.includes(key)).map(([key]) => [key, values[key]])
  return {
    name: emp.name, hireDate: emp.hireDate, leaveDate: hasLeft(emp, today) ? emp.leaveDate : '', ...Object.fromEntries(chosen), company: companyOf(state),
  }
}

// 번호가 붙기 전의 내용. 미리보기와 발급이 같은 것을 쓴다
export const draftIssuance = (state, input, today) => {
  const emp = findEmployee(state, input.employeeId)
  return {
    number: '', type: input.type, employeeId: emp.id, issuedOn: today, purpose: clean(input.purpose), submitTo: clean(input.submitTo),
    content: contentOf(state, emp, input.items ?? [], today),
  }
}

const serialOf = (number) => Number(number.split('-')[1])

// 취소한 번호도 세므로 다시 쓰지 않는다
const nextNumber = (issuances, year) => {
  const used = issuances.filter((r) => r.number.startsWith(`${year}-`)).map((r) => serialOf(r.number))
  return `${year}-${String(Math.max(0, ...used) + 1).padStart(3, '0')}`
}

const inputProblem = (state, input, today) => {
  const emp = findEmployee(state, input.employeeId)
  if (!emp) return '직원을 선택해 주세요.'
  if (!availableTypes(emp, today).includes(input.type)) return '이 직원에게 발급할 수 없는 증명서입니다. 종류를 다시 골라 주세요.'
  if (clean(input.purpose).length > MAX_TEXT) return `용도는 ${MAX_TEXT}자 이내로 입력해 주세요.`
  if (clean(input.submitTo).length > MAX_TEXT) return `제출처는 ${MAX_TEXT}자 이내로 입력해 주세요.`
  return companyProblem(state)
}

export const createIssuance = (state, input, today, ctx) => {
  const problem = inputProblem(state, input, today)
  if (problem) return fail(problem)
  const at = ctx.now()
  const created = {
    ...draftIssuance(state, input, today), id: ctx.newId(), number: nextNumber(state.issuances, yearOf(today)), cancelled: false, createdAt: at, updatedAt: at,
  }
  return ok({ ...state, issuances: [...state.issuances, created] }, created)
}

export const cancelIssuance = (state, id, ctx) => {
  const current = state.issuances.find((r) => r.id === id)
  if (!current) return fail('발급 기록을 찾을 수 없습니다.')
  if (current.cancelled) return fail('이미 취소한 증명서입니다.')
  const at = ctx.now()
  return ok({ ...state, issuances: replaceById(state.issuances, id, { cancelled: true, cancelledAt: at, updatedAt: at }) })
}

// PC 두 대에서 동시에 발급하면 번호가 겹칠 수 있다
export const duplicateNumbers = (issuances) => {
  const numbers = issuances.map((r) => r.number)
  return new Set(numbers.filter((n, i) => numbers.indexOf(n) !== i))
}

export const searchIssuances = (issuances, { query = '', type = '', year = '' } = {}) => {
  const q = clean(query).toLowerCase()
  const matches = (r) => !q || [r.number, r.content.name, r.purpose, r.submitTo].some((text) => (text ?? '').toLowerCase().includes(q))
  return issuances
    .filter((r) => matches(r) && (!type || r.type === type) && (!year || r.issuedOn.startsWith(`${year}-`)))
    .toSorted((a, b) => yearOf(b.issuedOn) - yearOf(a.issuedOn) || serialOf(b.number) - serialOf(a.number))
}
