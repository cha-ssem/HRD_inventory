// 직원의 회사메일(필수)·개인메일(선택) 규칙
import { clean } from './result.js'

export const MAX_EMAIL = 100
const EMAIL = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/

export const isEmail = (value) => typeof value === 'string' && value.length <= MAX_EMAIL && EMAIL.test(value)
export const hasCompanyEmail = (emp) => Boolean(emp.companyEmail)

// 메일 칸이 생기기 전에 퇴사한 사람은 회사메일 없이도 고칠 수 있다
export const emailProblem = ({ companyEmail, personalEmail }, current) => {
  if (!companyEmail && current?.status !== '퇴사') return '회사메일을 입력해 주세요.'
  if (companyEmail && !isEmail(companyEmail)) return '회사메일 형식이 올바르지 않습니다. 예: name@example.com'
  if (personalEmail && !isEmail(personalEmail)) return '개인메일 형식이 올바르지 않습니다. 예: name@example.com'
  return personalEmail && personalEmail.toLowerCase() === companyEmail.toLowerCase() ? '개인메일이 회사메일과 같습니다. 다르게 적거나 비워 주세요.' : ''
}

// 같은 회사메일을 쓰는 다른 직원. 퇴사한 사람의 주소는 새 직원이 이어받을 수 있다
export const emailOwner = (employees, companyEmail, exceptId) => {
  const wanted = clean(companyEmail).toLowerCase()
  return wanted ? employees.find((e) => e.id !== exceptId && e.status !== '퇴사' && clean(e.companyEmail).toLowerCase() === wanted) : undefined
}
