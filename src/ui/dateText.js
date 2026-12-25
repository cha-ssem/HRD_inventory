// 좁은 칸에 쓰는 짧은 날짜 (12/25, 12/31~1/1)
export const shortDate = (iso) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`
export const shortPeriod = ({ startDate, endDate }) => (startDate === endDate ? shortDate(startDate) : `${shortDate(startDate)}~${shortDate(endDate)}`)
