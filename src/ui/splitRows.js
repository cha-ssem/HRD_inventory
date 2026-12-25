// 긴 표를 좌우 두 줄로 나눈다. 짧은 표는 한 줄이 읽기 쉬워 그대로 둔다
const MAX_SINGLE = 12

export const splitRows = (rows) => {
  if (rows.length <= MAX_SINGLE) return [rows]
  const half = Math.ceil(rows.length / 2)
  return [rows.slice(0, half), rows.slice(half)]
}
