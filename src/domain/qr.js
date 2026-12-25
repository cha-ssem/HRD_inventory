// 주소를 QR 코드로 바꾼다. 주소를 바깥 서비스에 보내지 않고 이 안에서 계산한다
import qrcode from 'qrcode-generator'

// 읽는 기계가 경계를 알아보도록 둘레에 비워 두는 칸 수 (QR 표준값)
export const QUIET = 4

// 검은 칸이 true인 정사각형 표
export const qrCells = (text) => {
  const code = qrcode(0, 'M')
  code.addData(text, 'Byte')
  code.make()
  const size = code.getModuleCount()
  return Array.from({ length: size }, (_, row) => Array.from({ length: size }, (__, col) => code.isDark(row, col)))
}

export const qrPath = (cells) => cells
  .flatMap((row, y) => row.map((dark, x) => (dark ? `M${x + QUIET} ${y + QUIET}h1v1h-1z` : '')))
  .join('')
