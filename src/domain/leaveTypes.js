// 휴가 종류 관리. 연차 차감 여부와 단위는 만든 뒤 바꾸지 않는다 (지난 연차 잔여가 달라지지 않도록).
import { clean, fail, ok, replaceById } from './result.js'

export const LEAVE_UNITS = [['day', '하루'], ['half', '0.5일 (반차)']]

const nameTaken = (state, name, exceptId) => state.leaveTypes.some((t) => t.id !== exceptId && t.name === name)

export const isActiveLeaveType = (type) => type.active !== false

export const activeLeaveTypes = (state) => state.leaveTypes.filter(isActiveLeaveType)

export const addLeaveType = (state, input, ctx) => {
  const name = clean(input.name)
  if (!name) return fail('휴가 종류 이름을 입력해 주세요.')
  if (nameTaken(state, name)) return fail('같은 이름의 휴가 종류가 있습니다.')
  if (!LEAVE_UNITS.some(([unit]) => unit === input.unit)) return fail('단위를 목록에서 선택해 주세요.')
  const at = ctx.now()
  const type = {
    id: ctx.newId(), name, unit: input.unit, deductsAnnual: Boolean(input.deductsAnnual), active: true, createdAt: at, updatedAt: at,
  }
  return ok({ ...state, leaveTypes: [...state.leaveTypes, type] }, type)
}

export const updateLeaveType = (state, id, input, ctx) => {
  const current = state.leaveTypes.find((t) => t.id === id)
  if (!current) return fail('휴가 종류를 찾을 수 없습니다.')
  const name = input.name === undefined ? current.name : clean(input.name)
  if (!name) return fail('휴가 종류 이름을 입력해 주세요.')
  if (nameTaken(state, name, id)) return fail('같은 이름의 휴가 종류가 있습니다.')
  const active = input.active === undefined ? isActiveLeaveType(current) : Boolean(input.active)
  return ok({ ...state, leaveTypes: replaceById(state.leaveTypes, id, { name, active, updatedAt: ctx.now() }) })
}
