import { describe, expect, it } from 'vitest'
import { attendanceCsv, cancelAttendance, monthlySummary, recordAttendance } from '../../src/domain/attendance.js'
import { baseState, employee, makeCtx } from './helpers.js'

const state = { ...baseState(), employees: [employee(), employee({ id: 'e2', empNo: 'A002', name: '박구름', deptId: 'd2' })] }
const entry = { employeeId: 'e1', date: '2026-12-21', type: '지각', note: ' 버스 ' }

describe('근태 기록 (ATT-01, 04)', () => {
  it('날짜별 근태를 기록한다', () => {
    const result = recordAttendance(state, entry, makeCtx('a'))
    expect(result.value).toMatchObject({ id: 'a-1', type: '지각', note: '버스', cancelled: false })
  })

  it.each([
    [{ employeeId: 'x' }, '직원을 선택해 주세요.'],
    [{ date: '2026-13-01' }, '날짜를 올바르게 입력해 주세요.'],
    [{ type: '낮잠' }, '근태 구분을 목록에서 선택해 주세요.'],
    [{ date: '2024-03-01' }, '입사일(2024-03-02) 이전 날짜에는 기록할 수 없습니다.'],
  ])('잘못된 입력 %o 은 거절한다', (patch, message) => {
    expect(recordAttendance(state, { ...entry, ...patch }, makeCtx()).error).toBe(message)
  })

  it('같은 날 기록이 있으면 취소 후에만 다시 입력할 수 있다', () => {
    const once = recordAttendance(state, entry, makeCtx('a')).state
    expect(recordAttendance(once, { ...entry, type: '결근' }, makeCtx()).error).toBe('이미 이 날짜에 기록이 있습니다. 기존 기록을 취소한 뒤 다시 입력해 주세요.')
    const cancelled = cancelAttendance(once, 'a-1', makeCtx()).state
    expect(cancelled.attendance[0].cancelled).toBe(true)
    expect(recordAttendance(cancelled, { ...entry, type: '결근' }, makeCtx('b')).ok).toBe(true)
    expect(cancelAttendance(cancelled, 'a-1', makeCtx()).error).toBe('이미 취소된 기록입니다.')
  })
})

describe('월별 현황 (ATT-05)과 내려받기 (ATT-06)', () => {
  const rec = (employeeId, date, type, cancelled = false) => ({ id: `${employeeId}${date}`, employeeId, date, type, note: '', cancelled })
  const filled = {
    ...state,
    attendance: [
      rec('e1', '2026-12-01', '지각'), rec('e1', '2026-12-02', '지각'), rec('e1', '2026-12-03', '결근', true),
      rec('e2', '2026-12-04', '출장'), rec('e1', '2026-11-30', '결근'),
    ],
  }

  it('그달 취소되지 않은 기록을 직원·구분별로 센다', () => {
    const rows = monthlySummary(filled, { month: '2026-12' })
    expect(rows.find((r) => r.employee.id === 'e1').counts).toMatchObject({ 지각: 2, 결근: 0 })
    expect(rows.find((r) => r.employee.id === 'e2').counts.출장).toBe(1)
    expect(monthlySummary(filled, { month: '2026-12', deptId: 'd2' }).map((r) => r.employee.id)).toEqual(['e2'])
  })

  it('엑셀에서 한글이 깨지지 않는 CSV를 만든다', () => {
    const csv = attendanceCsv(filled, { month: '2026-12' })
    expect(csv.startsWith('\uFEFF사번,이름,부서,날짜,구분,메모')).toBe(true)
    expect(csv).toContain('A001,김하늘,생산,2026-12-01,지각,')
    expect(csv).not.toContain('2026-12-03')
    expect(csv).not.toContain('2026-11-30')
  })
})
