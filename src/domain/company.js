// 증명서에 찍히는 회사 정보. 코드에는 넣지 않고 설정에서 입력한다
import { clean, fail, ok } from './result.js'

const PHONE_PATTERN = /^[0-9+()\- ]{0,20}$/

export const companyOf = (state) => state.settings.company ?? { name: '', ceo: '', address: '', phone: '' }

// 발급할 수 있으면 빈 글자
export const companyProblem = (state) => {
  const { name, ceo } = companyOf(state)
  return name && ceo ? '' : '회사명과 대표자가 없어 발급할 수 없습니다. 설정에서 회사 정보를 먼저 입력해 주세요.'
}

export const updateCompany = (state, input, ctx) => {
  const company = { name: clean(input.name), ceo: clean(input.ceo), address: clean(input.address), phone: clean(input.phone) }
  if (!company.name || company.name.length > 50) return fail('회사명을 50자 이내로 입력해 주세요.')
  if (!company.ceo || company.ceo.length > 30) return fail('대표자 이름을 30자 이내로 입력해 주세요.')
  if (company.address.length > 100) return fail('주소는 100자 이내로 입력해 주세요.')
  if (!PHONE_PATTERN.test(company.phone)) return fail('전화번호는 숫자와 하이픈(-)으로 20자 이내로 입력해 주세요.')
  return ok({ ...state, settings: { ...state.settings, company, updatedAt: ctx.now() } })
}
