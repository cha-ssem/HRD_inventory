// 회사 로고. 줄인 그림을 글자(data URL)로 바꿔 설정에 저장한다
import { fail, ok } from './result.js'

// 구글 시트 한 칸(5만 자)에 다른 설정과 함께 들어가는 크기
export const MAX_LOGO_LENGTH = 36_000
const LOGO_PATTERN = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/

export const logoOf = (state) => state.settings.logo ?? ''

export const isLogo = (value) => value === '' || (typeof value === 'string' && LOGO_PATTERN.test(value))

// logo가 빈 글자면 지운다. 지운 것도 시트로 보내도록 빈 글자로 남긴다
export const updateLogo = (state, logo, ctx) => {
  if (!isLogo(logo)) return fail('로고는 PNG 또는 JPG 그림만 넣을 수 있습니다.')
  if (logo.length > MAX_LOGO_LENGTH) return fail('로고 그림이 너무 큽니다. 더 단순하거나 작은 그림을 넣어 주세요.')
  return ok({ ...state, settings: { ...state.settings, logo, updatedAt: ctx.now() } })
}
