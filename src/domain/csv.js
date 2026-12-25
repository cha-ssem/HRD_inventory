// 엑셀에서 저장한 CSV를 읽고, 엑셀에서 열 CSV를 만든다. 큰따옴표로 감싼 칸과 칸 안의 쉼표·줄바꿈을 처리한다.
const BOM = '\uFEFF'

const step = (acc, ch, next) => {
  if (acc.quoted) {
    if (ch === '"' && next === '"') return { ...acc, cell: `${acc.cell}"`, skip: true }
    if (ch === '"') return { ...acc, quoted: false }
    return { ...acc, cell: acc.cell + ch }
  }
  if (ch === '"') return { ...acc, quoted: true }
  if (ch === ',') return { ...acc, row: [...acc.row, acc.cell], cell: '' }
  if (ch === '\n') return { ...acc, rows: [...acc.rows, [...acc.row, acc.cell]], row: [], cell: '' }
  if (ch === '\r') return acc
  return { ...acc, cell: acc.cell + ch }
}

export const parseCsv = (text) => {
  const source = text.replace(/^\uFEFF/, '')
  const chars = [...source]
  const final = chars.reduce((acc, ch, i) => (acc.skip ? { ...acc, skip: false } : step(acc, ch, chars[i + 1])), {
    rows: [], row: [], cell: '', quoted: false, skip: false,
  })
  const rows = final.cell || final.row.length ? [...final.rows, [...final.row, final.cell]] : final.rows
  return rows.filter((row) => row.some((cell) => cell.trim() !== ''))
}

const escapeCell = (value) => {
  const text = String(value ?? '')
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

// 엑셀이 수식으로 읽지 않도록 =, +, -, @, 탭, 줄바꿈(CR)으로 시작하는 글자 앞에 작은따옴표를 붙인다
const neutralize = (value) => (typeof value === 'string' && /^[=+\-@\t\r]/.test(value) ? `'${value}` : value)

export const toCsv = (rows) => BOM + rows.map((row) => row.map((v) => escapeCell(neutralize(v))).join(',')).join('\r\n')

// 위에서 붙인 작은따옴표를 뗀다. 내려받은 파일을 다시 올릴 때 쓴다
export const unquoteFormula = (value) => value.replace(/^'(?=[=+\-@])/, '')

// 엑셀의 「CSV UTF-8」과 일반 「CSV」(한국어 윈도우 글자)를 모두 읽는다
export const decodeCsv = (bytes) => {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('euc-kr').decode(bytes)
  }
}
