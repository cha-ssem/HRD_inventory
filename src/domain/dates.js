// 날짜는 모두 'YYYY-MM-DD' 문자열로 다룬다. 문자열 비교가 곧 날짜 비교가 된다.
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

const pad = (n) => String(n).padStart(2, '0')

const parts = (iso) => {
  const [, y, m, d] = iso.match(DATE_PATTERN)
  return { y: Number(y), m: Number(m), d: Number(d) }
}

const fromParts = (y, m, d) => toISODate(new Date(y, m - 1, d))

export const toISODate = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

export const todayISO = (now = new Date()) => toISODate(now)

export const isValidDate = (value) => {
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) return false
  const { y, m, d } = parts(value)
  return fromParts(y, m, d) === value
}

export const addDays = (iso, days) => {
  const { y, m, d } = parts(iso)
  return fromParts(y, m, d + days)
}

export const addYears = (iso, years) => {
  const { y, m, d } = parts(iso)
  const lastDay = new Date(y + years, m, 0).getDate()
  return fromParts(y + years, m, Math.min(d, lastDay))
}

export const fullYearsBetween = (start, end) => {
  if (end < start) return 0
  const a = parts(start)
  const b = parts(end)
  const beforeAnniversary = b.m < a.m || (b.m === a.m && b.d < a.d)
  return b.y - a.y - (beforeAnniversary ? 1 : 0)
}

export const fullMonthsBetween = (start, end) => {
  if (end < start) return 0
  const a = parts(start)
  const b = parts(end)
  const months = (b.y - a.y) * 12 + (b.m - a.m)
  return b.d < a.d ? months - 1 : months
}

export const weekdaysBetween = (start, end) => {
  const count = (day, total) => {
    if (day > end) return total
    const weekday = new Date(`${day}T00:00:00`).getDay()
    return count(addDays(day, 1), weekday === 0 || weekday === 6 ? total : total + 1)
  }
  return end < start ? 0 : count(start, 0)
}

export const rangesOverlap = ([aStart, aEnd], [bStart, bEnd]) => aStart <= bEnd && bStart <= aEnd

export const yearOf = (iso) => Number(iso.slice(0, 4))

export const monthOf = (iso) => iso.slice(0, 7)

// 이번 달부터 지난 달 순으로 count개
export const recentMonths = (today, count) => Array.from({ length: count - 1 }).reduce(
  (list) => [...list, monthOf(addDays(`${list.at(-1)}-01`, -1))], [monthOf(today)])

export const daysBetween = (start, end) => Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000)

// 그 주의 월요일 (한 주는 월요일부터 일요일까지)
export const mondayOf = (iso) => addDays(iso, -((new Date(`${iso}T00:00:00`).getDay() + 6) % 7))
// 'YYYY-MM'의 마지막 날
export const lastDayOf = (month) => addDays(`${monthOf(addDays(`${month}-01`, 31))}-01`, -1)
