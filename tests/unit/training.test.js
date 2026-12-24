import { describe, expect, it } from 'vitest'
import { addCourse, updateCourse } from '../../src/domain/courses.js'
import { cancelEnrollment, recordEnrollments, trainingHours } from '../../src/domain/enrollments.js'
import { baseState, employee, makeCtx } from './helpers.js'

const course = {
  title: ' 직장 내 성희롱 예방교육 ', category: '법정 의무', method: '온라인', hours: '1', mandatory: true, requiredHours: '1', targetDeptIds: [],
}

describe('교육과정 (EDU-01)', () => {
  it('과정을 추가하고 시간을 숫자로 바꾼다', () => {
    const result = addCourse(baseState(), course, makeCtx('c'))
    expect(result.value).toMatchObject({ id: 'c-1', title: '직장 내 성희롱 예방교육', hours: 1, mandatory: true, requiredHours: 1, active: true })
  })

  it.each([
    [{ title: '' }, '과정명을 입력해 주세요.'],
    [{ category: '취미' }, '분류를 목록에서 선택해 주세요.'],
    [{ method: '방송' }, '방식을 목록에서 선택해 주세요.'],
    [{ hours: '0' }, '교육 시간은 0보다 크고 1000 이하인 숫자로 입력해 주세요.'],
    [{ hours: 'abc' }, '교육 시간은 0보다 크고 1000 이하인 숫자로 입력해 주세요.'],
    [{ requiredHours: '0' }, '의무교육은 연간 필요 시간을 0보다 크게 입력해 주세요.'],
    [{ targetDeptIds: ['nope'] }, '대상 부서를 다시 선택해 주세요.'],
  ])('잘못된 입력 %o 은 거절한다', (patch, message) => {
    expect(addCourse(baseState(), { ...course, ...patch }, makeCtx()).error).toBe(message)
  })

  it('의무교육이 아니면 필요 시간은 0으로 둔다', () => {
    const result = addCourse(baseState(), { ...course, mandatory: false, requiredHours: '' }, makeCtx())
    expect(result.value).toMatchObject({ mandatory: false, requiredHours: 0 })
  })

  it('과정명이 겹치면 거절하고, 수정·사용 중지를 할 수 있다', () => {
    const state = addCourse(baseState(), course, makeCtx('c')).state
    expect(addCourse(state, course, makeCtx()).error).toBe('같은 이름의 과정이 있습니다.')
    const updated = updateCourse(state, 'c-1', { ...course, hours: '2', active: false }, makeCtx())
    expect(updated.state.courses[0]).toMatchObject({ hours: 2, active: false })
    expect(updateCourse(state, 'x', course, makeCtx()).error).toBe('과정을 찾을 수 없습니다.')
    expect(updateCourse(state, 'c-1', { ...course, title: '' }, makeCtx()).error).toBe('과정명을 입력해 주세요.')
  })
})

describe('수강 기록 (EDU-02, 03)', () => {
  const state = {
    ...addCourse(baseState(), course, makeCtx('c')).state,
    employees: [employee(), employee({ id: 'e2', empNo: 'A002' }), employee({ id: 'e3', empNo: 'A003', status: '퇴사' })],
  }
  const entry = { courseId: 'c-1', employeeIds: ['e1', 'e2'], date: '2026-11-03', completed: true, hours: '', note: ' 본사 ' }

  it('여러 직원에게 한 번에 기록하고, 시간이 비면 과정 시간을 쓴다', () => {
    const result = recordEnrollments(state, entry, makeCtx('r'))
    expect(result.ok).toBe(true)
    expect(result.value).toBe(2)
    expect(result.state.enrollments[1]).toMatchObject({ id: 'r-2', employeeId: 'e2', hours: 1, completed: true, note: '본사', cancelled: false })
  })

  it('같은 날 같은 과정 기록이 이미 있으면 거절한다', () => {
    const once = recordEnrollments(state, entry, makeCtx('r')).state
    expect(recordEnrollments(once, { ...entry, employeeIds: ['e2'] }, makeCtx()).error).toBe('이미 같은 날 기록이 있는 직원이 있습니다: A002')
  })

  it.each([
    [{ courseId: 'x' }, '교육과정을 선택해 주세요.'],
    [{ employeeIds: [] }, '직원을 한 명 이상 선택해 주세요.'],
    [{ employeeIds: ['zz'] }, '선택한 직원을 찾을 수 없습니다.'],
    [{ employeeIds: ['e3'] }, '퇴사한 직원에게는 기록할 수 없습니다: A003'],
    [{ date: '2026-02-31' }, '교육일을 올바른 날짜로 입력해 주세요.'],
    [{ hours: '-1' }, '이수 시간은 0 이상 1000 이하인 숫자로 입력해 주세요.'],
  ])('잘못된 입력 %o 은 거절한다', (patch, message) => {
    expect(recordEnrollments(state, { ...entry, ...patch }, makeCtx()).error).toBe(message)
  })

  it('취소는 지우지 않고 표시만 하며, 두 번 취소할 수 없다', () => {
    const recorded = recordEnrollments(state, entry, makeCtx('r')).state
    const cancelled = cancelEnrollment(recorded, 'r-1', makeCtx())
    expect(cancelled.state.enrollments).toHaveLength(2)
    expect(cancelled.state.enrollments[0]).toMatchObject({ cancelled: true, cancelledAt: '2026-12-24T09:00:00.000Z' })
    expect(cancelEnrollment(cancelled.state, 'r-1', makeCtx()).error).toBe('이미 취소된 기록입니다.')
    expect(cancelEnrollment(recorded, 'x', makeCtx()).error).toBe('기록을 찾을 수 없습니다.')
  })

  it('이수한 기록만 연도별로 시간을 합친다 (EDU-05)', () => {
    const enrollments = [
      { employeeId: 'e1', date: '2026-01-10', hours: 2, completed: true, cancelled: false },
      { employeeId: 'e1', date: '2026-05-10', hours: 3, completed: true, cancelled: true },
      { employeeId: 'e1', date: '2026-06-10', hours: 4, completed: false, cancelled: false },
      { employeeId: 'e2', date: '2026-06-10', hours: 1.5, completed: true, cancelled: false },
      { employeeId: 'e1', date: '2025-06-10', hours: 8, completed: true, cancelled: false },
    ]
    expect(trainingHours(enrollments, { year: 2026 })).toBe(3.5)
    expect(trainingHours(enrollments, { year: 2026, employeeIds: ['e1'] })).toBe(2)
  })
})
