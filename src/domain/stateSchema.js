// 저장 데이터·백업 파일의 항목 검사 (2-0 리뷰 M1). 예전 형식과 맞도록 시각·사용 여부 같은 나중에 생긴 값은 검사하지 않는다.
import { isValidDate } from './dates.js'
import { STATE_VERSION } from './defaults.js'
import { isLogo } from './logo.js'
import { isFormUrl, isQuestionList } from './surveys.js'

const text = (v) => typeof v === 'string' && v.length > 0
const anyText = (v) => typeof v === 'string'
const num = (v) => typeof v === 'number' && Number.isFinite(v)
const date = (v) => isValidDate(v)
const bool = (v) => typeof v === 'boolean'
const list = (v) => Array.isArray(v)
// 나중에 생긴 항목: 없어도 되지만 있으면 목록이어야 한다
const listIfAny = (v) => v === undefined || Array.isArray(v)
const textIfAny = (v) => v === undefined || anyText(v)
const dateIfAny = (v) => v === undefined || v === '' || isValidDate(v)

const texts = (keys) => (v) => Boolean(v) && typeof v === 'object' && keys.every((key) => anyText(v[key]))
const companyTexts = texts(['name', 'ceo', 'address', 'phone'])
const company = (v) => companyTexts(v) && (v.industry === undefined || anyText(v.industry))
const issuer = (v) => v === undefined || texts(['dept', 'name'])(v)
const issued = (v) => Boolean(v) && text(v.name) && date(v.hireDate) && dateIfAny(v.leaveDate) && company(v.company) && issuer(v.issuer)

// 나중에 생겨서 예전 데이터에는 없을 수 있는 목록
const NEW_LISTS = ['issuances', 'surveys']

// [목록 키, 이름, [필드, 이름, 검사]...]
const LISTS = [
  ['departments', '부서', [['id', '번호', text], ['name', '이름', text], ['active', '사용 여부', bool]]],
  ['employees', '직원', [['id', '번호', text], ['empNo', '사번', text], ['name', '이름', text], ['deptId', '부서', anyText], ['rank', '직급', anyText], ['hireDate', '입사일', date], ['status', '상태', text], ['companyEmail', '회사메일', textIfAny], ['personalEmail', '개인메일', textIfAny]]],
  ['courses', '교육과정', [['id', '번호', text], ['title', '과정명', text], ['hours', '시간', num], ['targetDeptIds', '대상 부서', list], ['competencyIds', '키우는 역량', listIfAny], ['startDate', '시작일', dateIfAny], ['endDate', '종료일', dateIfAny]]],
  ['enrollments', '수강 기록', [['id', '번호', text], ['employeeId', '직원', text], ['courseId', '과정', text], ['date', '교육일', date], ['hours', '시간', num]]],
  ['attendance', '근태', [['id', '번호', text], ['employeeId', '직원', text], ['date', '날짜', date], ['type', '구분', text]]],
  ['leaves', '휴가', [['id', '번호', text], ['employeeId', '직원', text], ['leaveTypeId', '종류', text], ['startDate', '시작일', date], ['endDate', '종료일', date], ['days', '일수', num]]],
  ['leaveTypes', '휴가 종류', [['id', '번호', text], ['name', '이름', text], ['unit', '단위', text]]],
  ['competencies', '역량 항목', [['id', '번호', text], ['name', '이름', text], ['scaleMax', '척도', num], ['jobs', '대상 직무', list]]],
  ['cycles', '평가 회차', [['id', '번호', text], ['name', '이름', text], ['status', '상태', text]]],
  ['reviews', '평가 점수', [['id', '번호', text], ['cycleId', '회차', text], ['employeeId', '직원', text], ['competencyId', '역량', text], ['score', '점수', num]]],
  ['issuances', '증명서', [['id', '번호', text], ['number', '발급 번호', text], ['type', '종류', text], ['employeeId', '직원', text], ['issuedOn', '발급일', date], ['content', '내용', issued]]],
  ['surveys', '설문', [['id', '번호', text], ['title', '제목', text], ['courseId', '과정', text], ['dueDate', '마감일', date], ['questions', '문항', list], ['formId', '폼 번호', text], ['url', '응답 주소', isFormUrl], ['editUrl', '폼 주소', isFormUrl], ['sentTo', '메일 보낸 사람', listIfAny]]],
]

const PARTICLE = { 번호: '가', 시간: '이', 일수: '가', 점수: '가', 척도: '가', 이름: '이', 상태: '가', 회차: '가', 역량: '이', 과정: '이', 직원: '이', 구분: '이', 종류: '가', 단위: '가', 부서: '가', 직급: '이', 사번: '이', 과정명: '이', 교육일: '이', 날짜: '가', 입사일: '이', 시작일: '이', 종료일: '이', '사용 여부': '가', '발급 번호': '가', '폼 번호': '가', '응답 주소': '가', '폼 주소': '가', '대상 부서': '가', '대상 직무': '가' }

const itemProblem = (item, fields) => {
  if (!item || typeof item !== 'object') return '항목 형식이 아닙니다.'
  const bad = fields.find(([key, , check]) => !check(item[key]))
  return bad ? `${bad[1]}(${bad[0]})${PARTICLE[bad[1]] ?? '이'} 없거나 형식이 다릅니다.` : ''
}

const listProblem = (state, [key, label, fields]) => {
  if (state[key] === undefined && NEW_LISTS.includes(key)) return ''
  if (!Array.isArray(state[key])) return `${label} 목록이 없습니다.`
  const index = state[key].findIndex((item) => itemProblem(item, fields))
  return index < 0 ? '' : `${label} ${index + 1}번째 항목: ${itemProblem(state[key][index], fields)}`
}

const rankProblem = (state) => {
  if (!Array.isArray(state.ranks)) return '직급 목록이 없습니다.'
  const index = state.ranks.findIndex((r) => typeof r !== 'string')
  return index < 0 ? '' : `직급 ${index + 1}번째 항목: 글자가 아닙니다.`
}

// 문제가 없으면 빈 글자, 있으면 첫 번째 문제를 사람이 읽을 수 있게 돌려준다
export const stateProblem = (state) => {
  if (!state || typeof state !== 'object' || Array.isArray(state)) return '데이터 형식이 아닙니다.'
  if (state.version !== STATE_VERSION) return '데이터 형식 번호(version)가 다릅니다.'
  const rule = state.settings?.annualLeaveRule
  if (!rule || typeof rule !== 'object') return '연차 규칙 설정이 없습니다.'
  if (state.settings.company !== undefined && !company(state.settings.company)) return '회사 정보 형식이 다릅니다.'
  if (state.settings.logo !== undefined && !isLogo(state.settings.logo)) return '회사 로고 형식이 다릅니다.'
  if (state.settings.surveyQuestions !== undefined && !isQuestionList(state.settings.surveyQuestions)) return '설문 기본 문항 형식이 다릅니다.'
  return rankProblem(state) || LISTS.map((spec) => listProblem(state, spec)).find(Boolean) || ''
}
