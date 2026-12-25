import { isValidDate } from './dates.js'
import { clean, fail, ok, replaceById } from './result.js'

export const COURSE_CATEGORIES = ['법정 의무', '직무', '안전', '리더십', '기타']
export const COURSE_METHODS = ['사내', '외부', '온라인']

export const toNumber = (value) => (typeof value === 'number' ? value : Number(clean(String(value ?? ''))))

// 예전 기록에는 이 항목이 없다 (Step 6-1에서 추가)
export const competencyIdsOf = (course) => course.competencyIds ?? []

// 교육 기간도 나중에 생긴 항목이라 없을 수 있다. 비워 두면 진행 중으로 보지 않는다
export const isOngoing = (course, today) => Boolean(course.active && course.startDate && course.startDate <= today && today <= course.endDate)

const normalize = (input) => {
  const mandatory = Boolean(input.mandatory)
  return {
    title: clean(input.title),
    category: clean(input.category),
    method: clean(input.method),
    hours: toNumber(input.hours),
    mandatory,
    requiredHours: mandatory ? toNumber(input.requiredHours) : 0,
    targetDeptIds: Array.isArray(input.targetDeptIds) ? [...input.targetDeptIds] : [],
    // 화면에 이 항목이 없었으면(역량 미등록 등) 넣지 않아, 고칠 때 원래 연결이 남는다
    ...(Array.isArray(input.competencyIds) ? { competencyIds: [...input.competencyIds] } : {}),
    ...(input.startDate === undefined && input.endDate === undefined ? {} : { startDate: clean(input.startDate), endDate: clean(input.endDate) }),
  }
}

const periodProblem = ({ startDate = '', endDate = '' }) => {
  if (!startDate && !endDate) return ''
  if (!startDate || !endDate) return '교육 시작일과 종료일을 함께 입력해 주세요.'
  if (!isValidDate(startDate) || !isValidDate(endDate)) return '교육 기간을 올바른 날짜로 입력해 주세요.'
  return endDate < startDate ? '교육 종료일은 시작일보다 앞설 수 없습니다.' : ''
}

const validate = (state, data, exceptId) => {
  if (!data.title) return '과정명을 입력해 주세요.'
  if (data.title.length > 60) return '과정명은 60자 이내로 입력해 주세요.'
  if (state.courses.some((c) => c.id !== exceptId && c.title === data.title)) return '같은 이름의 과정이 있습니다.'
  if (!COURSE_CATEGORIES.includes(data.category)) return '분류를 목록에서 선택해 주세요.'
  if (!COURSE_METHODS.includes(data.method)) return '방식을 목록에서 선택해 주세요.'
  if (!(data.hours > 0 && data.hours <= 1000)) return '교육 시간은 0보다 크고 1000 이하인 숫자로 입력해 주세요.'
  if (data.mandatory && !(data.requiredHours > 0 && data.requiredHours <= 1000)) return '의무교육은 연간 필요 시간을 0보다 크게 입력해 주세요.'
  if (data.targetDeptIds.some((id) => !state.departments.some((d) => d.id === id))) return '대상 부서를 다시 선택해 주세요.'
  if (competencyIdsOf(data).some((id) => !state.competencies.some((c) => c.id === id))) return '키우는 역량을 다시 선택해 주세요.'
  return periodProblem(data)
}

export const addCourse = (state, input, ctx) => {
  const data = normalize(input)
  const error = validate(state, data)
  if (error) return fail(error)
  const at = ctx.now()
  const created = { id: ctx.newId(), startDate: '', endDate: '', ...data, competencyIds: competencyIdsOf(data), active: true, createdAt: at, updatedAt: at }
  return ok({ ...state, courses: [...state.courses, created] }, created)
}

export const updateCourse = (state, id, input, ctx) => {
  if (!state.courses.some((c) => c.id === id)) return fail('과정을 찾을 수 없습니다.')
  const data = normalize(input)
  const error = validate(state, data, id)
  if (error) return fail(error)
  const active = input.active === undefined ? true : Boolean(input.active)
  return ok({ ...state, courses: replaceById(state.courses, id, { ...data, active, updatedAt: ctx.now() }) })
}

export const findCourse = (state, id) => state.courses.find((c) => c.id === id)
