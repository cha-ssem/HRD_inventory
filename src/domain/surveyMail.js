// 만족도조사 메일: 받을 사람 고르기, 보낸 기록, 미리보기 글. 주소와 글은 서버가 시트에서 다시 찾아 보낸다
import { addDays } from './dates.js'
import { hasCompanyEmail } from './email.js'
import { isEmployed } from './employees.js'
import { changeSurvey } from './surveys.js'

// 해마다 되풀이하는 교육에서 지난해 들은 사람까지 체크하지 않도록, 마지막 교육일부터 이 날수 안에 들은 사람만 처음에 체크한다
const RECENT_DAYS = 90

// 그 과정을 들은 재직·휴직자. picked: 처음에 체크할지
export const mailTargets = (state, survey) => {
  const records = state.enrollments.filter((r) => !r.cancelled && r.courseId === survey.courseId)
  const latest = records.reduce((map, r) => (r.date > (map[r.employeeId] ?? '') ? { ...map, [r.employeeId]: r.date } : map), {})
  const people = state.employees.filter((e) => isEmployed(e) && latest[e.id])
  const newest = people.map((e) => latest[e.id]).toSorted().at(-1)
  const sentOn = Object.fromEntries((survey.sentTo ?? []).map((s) => [s.employeeId, s.on]))
  return people.map((employee) => {
    const recent = latest[employee.id] >= addDays(newest, -RECENT_DAYS)
    return {
      employee, date: latest[employee.id], sentOn: sentOn[employee.id] ?? '',
      picked: recent && employee.status === '재직' && hasCompanyEmail(employee) && !sentOn[employee.id],
    }
  }).toSorted((a, b) => b.date.localeCompare(a.date) || a.employee.empNo.localeCompare(b.employee.empNo))
}

export const recordMailSent = (state, surveyId, employeeIds, on, ctx) => {
  const before = state.surveys.find((s) => s.id === surveyId)?.sentTo ?? []
  const sentTo = [...before.filter((s) => !employeeIds.includes(s.employeeId)), ...employeeIds.map((employeeId) => ({ employeeId, on }))]
  return changeSurvey(state, surveyId, { sentTo }, ctx)
}

// 서버(apps-script/Mail.gs의 surveyMailText)가 보내는 글과 같아야 한다. 검사에서 둘을 견준다
export const mailText = (survey, name) => ({
  subject: `[설문 요청] ${survey.title}`,
  body: [
    `${name} 님, 안녕하세요.`, '', '교육에 참여해 주셔서 감사합니다.', `${survey.title}에 답해 주세요.`, '',
    survey.url, '', `응답 마감일: ${survey.dueDate}`, '이름과 이메일은 받지 않으므로 편하게 답해 주세요.',
  ].join('\n'),
})
