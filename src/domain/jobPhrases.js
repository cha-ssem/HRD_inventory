// 증명서의 담당 업무 제안 세 가지: 전에 직접 적은 문구 → 업종과 직무의 예시 문구 → 부서와 직무로 만든 문구
import { companyOf } from './company.js'
import { COMMON_PHRASES, INDUSTRY_PHRASES } from './jobPhraseTable.js'
import { departmentName } from './organization.js'

const SUGGESTIONS = 3

// 직무 이름에 든 낱말 중 가장 긴 것의 문구 (「품질보증」은 「품질」보다 먼저)
const lookUp = (table, job) => {
  const [word] = Object.keys(table).filter((key) => job.includes(key)).toSorted((a, b) => b.length - a.length)
  return word ? table[word] : null
}

const composed = (dept, job) => {
  const base = job.replace(/\s*업무$/, '')
  const place = /[부팀실과]$/.test(dept) ? dept : `${dept} 부서`
  return [`${base} 업무`, `${place} ${base} 업무`, `${base} 및 관련 업무`]
}

// 같은 직무의 직원에게 발급할 때 직접 적은 문구. 최근 것부터
const written = (state, job, known) => {
  const sameJob = new Set(state.employees.filter((e) => e.job === job).map((e) => e.id))
  return state.issuances
    .filter((r) => !r.cancelled && sameJob.has(r.employeeId) && r.content.job && !known.includes(r.content.job))
    .map((r) => r.content.job).reverse()
}

export const suggestJobs = (state, emp) => {
  const job = emp.job ?? ''
  if (!job) return []
  const table = lookUp(INDUSTRY_PHRASES[companyOf(state).industry] ?? {}, job) ?? lookUp(COMMON_PHRASES, job) ?? []
  const made = composed(departmentName(state, emp.deptId), job)
  return [...new Set([...written(state, job, [job, ...table, ...made]), ...table, ...made])].slice(0, SUGGESTIONS)
}

// 업종이 비어 있어 짧은 문구만 나오지만, 업종을 고르면 준비된 문구가 나올 수 있는 직무인지
export const needsIndustry = (state, emp) => {
  const job = emp.job ?? ''
  if (!job || companyOf(state).industry || lookUp(COMMON_PHRASES, job)) return false
  return Object.values(INDUSTRY_PHRASES).some((table) => lookUp(table, job))
}
