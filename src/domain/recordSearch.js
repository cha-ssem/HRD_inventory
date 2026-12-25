// 지난 기록 찾기: 근태·휴가·교육 기록을 직원, 기간, 과정으로 거른다. 취소한 기록과 퇴사한 직원의 기록도 나온다.
import { searchEmployees } from './employees.js'

const startOf = (record) => record.startDate ?? record.date
const endOf = (record) => record.endDate ?? record.date

const newestFirst = (a, b) => startOf(b).localeCompare(startOf(a)) || (b.createdAt ?? '').localeCompare(a.createdAt ?? '')

export const searchRecords = (records, employees, { query = '', from = '', to = '', courseId = '' } = {}) => {
  if (from && to && from > to) return { rows: [], error: '시작일이 종료일보다 늦습니다. 기간을 확인해 주세요.' }
  const people = query.trim() ? new Set(searchEmployees(employees, { query }).map((e) => e.id)) : null
  const matches = (r) => (!people || people.has(r.employeeId))
    && (!from || endOf(r) >= from) && (!to || startOf(r) <= to) && (!courseId || r.courseId === courseId)
  return { rows: records.filter(matches).toSorted(newestFirst), error: '' }
}
