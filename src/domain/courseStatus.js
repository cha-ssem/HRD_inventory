// 교육과정 화면의 요약 카드와 표. 카드와 표가 같은 규칙을 쓴다
import { competencyIdsOf, isOngoing } from './courses.js'
import { addDays, addYears, mondayOf, yearOf } from './dates.js'
import { completedEnrollments } from './enrollments.js'
import { mandatoryStatus } from './mandatory.js'

const FOCUS = {
  active: ({ course }) => course.active,
  ongoing: ({ ongoing }) => ongoing,
  unfinished: ({ targets, done }) => targets !== null && done < targets,
  unlinked: ({ unlinked }) => unlinked,
}

// 의무교육은 필요 시간을 채운 인원과 대상 인원, 다른 과정은 올해 이수한 인원 (targets는 null)
const progressOf = (status, records, course) => {
  const mandatory = status.find((row) => row.course.id === course.id)
  if (mandatory) return { done: mandatory.targets.length - mandatory.incomplete.length, targets: mandatory.targets.length }
  return { done: new Set(records.filter((r) => r.courseId === course.id).map((r) => r.employeeId)).size, targets: null }
}

export const courseRows = (state, today, focus = '') => {
  const year = yearOf(today)
  const status = mandatoryStatus(state, year)
  const records = completedEnrollments(state.enrollments, year)
  // 사용 중지한 역량은 교육 추천에 나오지 않으므로 연결되지 않은 것으로 본다
  const usable = new Set(state.competencies.filter((c) => c.active).map((c) => c.id))
  const rows = state.courses.map((course) => ({
    course,
    ...progressOf(status, records, course),
    ongoing: isOngoing(course, today),
    unlinked: course.active && !course.mandatory && !competencyIdsOf(course).some((id) => usable.has(id)),
  }))
  const shown = FOCUS[focus] ? rows.filter(FOCUS[focus]) : rows
  return focus === 'ongoing' ? shown.toSorted((a, b) => a.course.endDate.localeCompare(b.course.endDate)) : shown
}

export const courseCards = (state, today) => {
  const rows = courseRows(state, today)
  const [active, ongoing, unfinished, unlinked] = ['active', 'ongoing', 'unfinished', 'unlinked'].map((key) => rows.filter(FOCUS[key]))
  const mandatory = active.filter(({ course }) => course.mandatory).length
  const sunday = addDays(mondayOf(today), 6)
  return {
    active: { count: active.length, mandatory },
    ongoing: { count: ongoing.length, endingThisWeek: ongoing.filter(({ course }) => course.endDate <= sunday).length },
    unfinished: { count: unfinished.length, mandatory },
    unlinked: { count: unlinked.length },
  }
}

// 올해 시작하면 월·일만 적는다. 1년 안에 끝나면 끝나는 해는 헷갈리지 않으므로 뺀다
export const periodText = ({ startDate, endDate }, today) => {
  if (!startDate) return ''
  const start = yearOf(startDate) === yearOf(today) ? startDate.slice(5) : startDate
  if (startDate === endDate) return start
  return `${start} ~ ${endDate < addYears(startDate, 1) ? endDate.slice(5) : endDate}`
}
