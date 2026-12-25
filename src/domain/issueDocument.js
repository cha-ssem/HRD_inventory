// 증명서에 찍히는 글 (발급 기록 → 표의 줄과 증명 문구)
import { addDays, daysBetween, fullMonthsBetween } from './dates.js'
import { EMPLOYMENT, ISSUE_ITEMS, RETIREMENT } from './issuances.js'

export const koreanDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number)
  return `${y}년 ${m}월 ${d}일`
}

// 첫날과 마지막 날을 모두 센다
export const durationText = (start, end) => {
  const months = fullMonthsBetween(start, addDays(end, 1))
  if (months < 1) return `${daysBetween(start, end) + 1}일`
  return [Math.floor(months / 12) ? `${Math.floor(months / 12)}년` : '', months % 12 ? `${months % 12}개월` : ''].filter(Boolean).join(' ')
}

const periodRows = ({ type, issuedOn, content: { hireDate, leaveDate } }) => {
  const duration = durationText(hireDate, leaveDate || issuedOn)
  if (type === RETIREMENT) return [['입사일', koreanDate(hireDate)], ['퇴사일', koreanDate(leaveDate)], ['근무 기간', duration]]
  return [[type === EMPLOYMENT ? '재직 기간' : '근무 기간', `${koreanDate(hireDate)} ~ ${leaveDate ? koreanDate(leaveDate) : '현재'} (${duration})`]]
}

const issuerText = ({ content: { issuer } }) => (issuer ? [issuer.dept, issuer.name].filter(Boolean).join(' ') : '')

// extras: 저장하지 않고 인쇄에만 쓰는 { birth, address }. 빈 줄은 적지 않는다
export const documentRows = (record, { birth = '', address = '' } = {}) => [
  ['성명', record.content.name],
  ['생년월일', birth ? koreanDate(birth) : ''],
  ['주소', address.trim()],
  ...ISSUE_ITEMS.map(([key, label]) => [label, record.content[key] ?? '']),
  ...periodRows(record),
  ['발급자', issuerText(record)],
  ['용도', record.purpose],
  ['제출처', record.submitTo],
].filter(([, value]) => value)

export const statementOf = ({ type, content }) => {
  if (type === EMPLOYMENT) return '위 사람은 위와 같이 재직하고 있음을 증명합니다.'
  if (type === RETIREMENT) return '위 사람은 위와 같이 근무하고 퇴직하였음을 증명합니다.'
  return `위 사람은 위와 같이 ${content.leaveDate ? '근무하였음' : '근무하고 있음'}을 증명합니다.`
}
