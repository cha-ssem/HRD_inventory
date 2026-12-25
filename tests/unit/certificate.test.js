// 수료증에서 읽은 값 확인과 과정 찾기 (src/domain/certificate.js, Step 2-4)
import { describe, expect, it } from 'vitest'
import { dateWarning, exactCourse, fitSize, matchCourses, photoProblem, toDraft } from '../../src/domain/certificate.js'

const course = (id, title, active = true) => ({ id, title, active })

describe('읽은 값 확인', () => {
  it('맞는 값은 입력칸에 채우고, 못 읽은 칸은 비우고 알린다', () => {
    expect(toDraft({ title: ' 산업안전 \n 교육 ', date: '2026-11-20', hours: 8 })).toEqual({ title: '산업안전 교육', date: '2026-11-20', hours: '8', missing: [] })
    expect(toDraft({ title: null, date: null, hours: null })).toEqual({ title: '', date: '', hours: '', missing: ['과정명', '교육일', '이수 시간'] })
  })
  it('형식이 틀린 값은 채우지 않는다', () => {
    expect(toDraft({ title: 3, date: '2026-02-30', hours: 0 }).missing).toEqual(['과정명', '교육일', '이수 시간'])
    expect(toDraft({ title: 'A', date: '2026.11.20', hours: 1001 }).missing).toEqual(['교육일', '이수 시간'])
    expect(toDraft(null).missing).toHaveLength(3)
    expect(toDraft({ title: 'A'.repeat(300), date: null, hours: null }).title).toHaveLength(100)
  })
  it('오늘보다 뒤인 교육일은 다시 확인하게 한다', () => {
    expect(dateWarning('2026-12-26', '2026-12-25')).toMatch(/오늘보다 뒤/)
    expect(dateWarning('2026-12-25', '2026-12-25')).toBe('')
    expect(dateWarning('', '2026-12-25')).toBe('')
  })
})

describe('등록된 과정 찾기', () => {
  const courses = [course('a', '산업안전보건교육'), course('b', '개인정보 보호 교육'), course('c', '엑셀 실무'), course('d', '산업안전보건교육 심화', false)]
  it('띄어쓰기·기호·연도가 달라도 같은 과정으로 본다', () => {
    expect(exactCourse(courses, '2026년 산업 안전·보건 교육')?.id).toBe('a')
    expect(exactCourse(courses, '개인정보보호교육')?.id).toBe('b')
    expect(exactCourse(courses, '')).toBeUndefined()
  })
  it('비슷한 순서로 후보를 보여 주고, 사용 중지한 과정과 다른 과정은 뺀다', () => {
    expect(matchCourses(courses, '산업안전보건 정기교육').map((c) => c.id)).toEqual(['a'])
    expect(matchCourses(courses, '요리')).toEqual([])
    expect(matchCourses(courses, '')).toEqual([])
  })
  it('이름만으로 같은 과정이 둘이면 자동으로 고르지 않는다', () => {
    expect(exactCourse([course('a', '안전 교육'), course('b', '안전교육')], '안전교육')).toBeUndefined()
  })
})

describe('사진 파일', () => {
  it('JPG·PNG만, 15MB까지 받는다', () => {
    expect(photoProblem({ type: 'image/jpeg', size: 1000 })).toBe('')
    expect(photoProblem({ type: 'application/pdf', size: 1000 })).toMatch(/PDF는 화면을 캡처/)
    expect(photoProblem({ type: 'image/heic', size: 1000 })).toMatch(/JPG·PNG/)
    expect(photoProblem({ type: 'image/png', size: 16 * 1024 * 1024 })).toMatch(/15MB/)
    expect(photoProblem(null)).toMatch(/골라/)
  })
  it('긴 변을 2000으로 줄이고, 작은 사진은 그대로 둔다', () => {
    expect(fitSize(4000, 3000)).toEqual({ width: 2000, height: 1500 })
    expect(fitSize(800, 600)).toEqual({ width: 800, height: 600 })
  })
})
