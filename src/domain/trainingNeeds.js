// 역량 차이 → 교육 추천 (Step 6-1, CMP-06). 확정한 평가만 쓰고 결과는 저장하지 않는다.
import { competencyIdsOf } from './courses.js'
import { isEmployed } from './employees.js'
import { competenciesFor } from './reviews.js'

// 척도의 절반 이하면 낮은 점수 (5점 척도면 2점 이하)
export const isLowScore = (score, scaleMax) => score * 2 <= scaleMax

const latestClosedCycle = (state, employeeId) => {
  const ids = new Set(state.reviews.filter((r) => r.employeeId === employeeId).map((r) => r.cycleId))
  return state.cycles
    .filter((c) => c.status === '확정' && ids.has(c.id))
    .toSorted((a, b) => b.endDate.localeCompare(a.endDate))[0]
}

// 직원마다 가장 최근 확정 회차의 점수. 지금 직무와 맞는, 사용 중인 역량만 본다
const evaluationOf = (state, employee) => {
  const cycle = latestClosedCycle(state, employee.id)
  if (!cycle) return null
  const scores = competenciesFor(state, employee).flatMap((competency) => {
    const review = state.reviews.find((r) => r.cycleId === cycle.id && r.employeeId === employee.id && r.competencyId === competency.id)
    return review ? [{ competency, score: review.score }] : []
  })
  return scores.length ? { employee, cycle, scores } : null
}

const coursesFor = (state, competencyId) => state.courses.filter((c) => c.active && competencyIdsOf(c).includes(competencyId))

const recommend = (state, { employee, cycle }, competencyId) => {
  const taken = new Set(state.enrollments
    .filter((r) => r.employeeId === employee.id && r.completed && !r.cancelled && r.date > cycle.endDate)
    .map((r) => r.courseId))
  return coursesFor(state, competencyId)
    .filter((c) => c.targetDeptIds.length === 0 || c.targetDeptIds.includes(employee.deptId))
    .map((c) => ({ id: c.id, title: c.title, done: taken.has(c.id) }))
}

const summaryOf = (state, evaluations) => state.competencies
  .map((competency) => {
    const scores = evaluations.flatMap((e) => e.scores).filter((s) => s.competency.id === competency.id).map((s) => s.score)
    return {
      competency,
      evaluated: scores.length,
      average: scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : null,
      lowCount: scores.filter((score) => isLowScore(score, competency.scaleMax)).length,
      courses: coursesFor(state, competency.id).map((c) => c.title),
    }
  })
  .filter((row) => row.evaluated > 0)
  .toSorted((a, b) => b.lowCount - a.lowCount)

export const trainingNeeds = (state) => {
  const evaluations = state.employees.filter(isEmployed).map((e) => evaluationOf(state, e)).filter(Boolean)
  const people = evaluations
    .map((evaluation) => ({
      employee: evaluation.employee,
      cycle: evaluation.cycle,
      lows: evaluation.scores
        .filter((s) => isLowScore(s.score, s.competency.scaleMax))
        .toSorted((a, b) => a.score / a.competency.scaleMax - b.score / b.competency.scaleMax)
        .map((s) => ({ ...s, courses: recommend(state, evaluation, s.competency.id) })),
    }))
    .filter((p) => p.lows.length > 0)
    .toSorted((a, b) => b.lows.length - a.lows.length || a.employee.empNo.localeCompare(b.employee.empNo, 'ko', { numeric: true }))
  return { evaluated: evaluations.length, competencies: summaryOf(state, evaluations), people }
}

// 한 역량이 낮은 직원 (점수가 낮은 순). 과정 이름은 화면 위에 한 번만 적으므로, 직원마다 다른 점만 담는다
export const peopleLowIn = (state, people, competencyId) => {
  const linked = coursesFor(state, competencyId)
  return people
    .flatMap(({ employee, cycle, lows }) => lows
      .filter((low) => low.competency.id === competencyId)
      .map(({ score, courses }) => {
        const open = new Set(courses.map((c) => c.id))
        return {
          employee, cycle, score,
          done: courses.filter((c) => c.done).map((c) => c.title),
          notTarget: linked.filter((c) => !open.has(c.id)).map((c) => c.title),
        }
      }))
    .toSorted((a, b) => a.score - b.score)
}
