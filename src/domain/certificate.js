// 수료증에서 읽은 값을 확인하고 등록된 과정을 찾는다 (Step 2-4). 저장은 사람이 확인한 뒤 recordEnrollments로 한다.
import { isValidDate } from './dates.js'

const MAX_TITLE = 100
const MAX_HOURS = 1000
const MAX_PHOTO_BYTES = 15 * 1024 * 1024
const MAX_EDGE = 2000
const MIN_SIMILARITY = 0.5
const MAX_CANDIDATES = 3

const cleanTitle = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE) : '')
const cleanDate = (value) => (typeof value === 'string' && isValidDate(value) ? value : '')
const cleanHours = (value) => (typeof value === 'number' && value > 0 && value <= MAX_HOURS ? String(value) : '')

// 읽은 값 → 입력칸에 넣을 글자. 형식이 틀리거나 못 읽은 칸은 비우고 missing에 남긴다
export const toDraft = (reading) => {
  const draft = { title: cleanTitle(reading?.title), date: cleanDate(reading?.date), hours: cleanHours(reading?.hours) }
  const missing = [['과정명', draft.title], ['교육일', draft.date], ['이수 시간', draft.hours]].filter(([, value]) => !value).map(([label]) => label)
  return { ...draft, missing }
}

export const dateWarning = (date, today) => (date && date > today ? '교육일이 오늘보다 뒤입니다. 수료증과 다시 비교해 주세요.' : '')

// 비교용 이름: 연도·띄어쓰기·기호를 뺀다
const nameKey = (title) => String(title ?? '').toLowerCase().replace(/\d{4}\s*년(도)?/g, '').replace(/[^\p{L}\p{N}]/gu, '')

const pairs = (text) => Array.from({ length: Math.max(text.length - 1, 0) }, (_, i) => text.slice(i, i + 2))

// 두 글자씩 잘라 겹치는 비율 (0~1)
const similarity = (a, b) => {
  const [left, right] = [pairs(a), pairs(b)]
  if (!left.length || !right.length) return a === b ? 1 : 0
  const rightSet = new Set(right)
  const leftSet = new Set(left)
  const shared = [...leftSet].filter((pair) => rightSet.has(pair)).length
  return (2 * shared) / (leftSet.size + rightSet.size)
}

export const matchCourses = (courses, title) => {
  const key = nameKey(title)
  if (!key) return []
  return courses.filter((c) => c.active)
    .map((course) => ({ course, score: similarity(nameKey(course.title), key) }))
    .filter(({ score }) => score >= MIN_SIMILARITY)
    .toSorted((a, b) => b.score - a.score)
    .slice(0, MAX_CANDIDATES)
    .map(({ course }) => course)
}

// 이름이 같은 과정이 딱 하나일 때만 자동으로 고른다
export const exactCourse = (courses, title) => {
  const key = nameKey(title)
  const same = key ? courses.filter((c) => c.active && nameKey(c.title) === key) : []
  return same.length === 1 ? same[0] : undefined
}

export const photoProblem = (file) => {
  if (!file) return '수료증 사진을 골라 주세요.'
  if (file.type === 'application/pdf') return 'PDF는 화면을 캡처해 사진(JPG·PNG)으로 올려 주세요.'
  if (!['image/jpeg', 'image/png'].includes(file.type)) return 'JPG·PNG 사진만 올릴 수 있습니다.'
  if (file.size > MAX_PHOTO_BYTES) return '사진이 너무 큽니다. 15MB 이하로 올려 주세요.'
  return ''
}

export const fitSize = (width, height) => {
  const scale = Math.min(1, MAX_EDGE / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}
