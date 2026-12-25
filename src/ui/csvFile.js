// CSV 파일 고르기 칸. 엑셀의 「CSV UTF-8」과 일반 「CSV」를 모두 읽는다
import { decodeCsv } from '../domain/csv.js'
import { h } from './dom.js'
import { toast } from './feedback.js'

const MAX_FILE_BYTES = 1024 * 1024

export const csvFileInput = (label, onText) => {
  const el = h('input', { type: 'file', accept: '.csv,text/csv', 'aria-label': label })
  el.addEventListener('change', async () => {
    const file = el.files?.[0]
    el.value = ''
    if (!file) return
    if (file.size > MAX_FILE_BYTES) {
      toast('CSV 파일은 1MB까지 올릴 수 있습니다. 파일을 나눠 주세요.', 'error')
      return
    }
    try {
      onText(decodeCsv(await file.arrayBuffer()))
    } catch {
      toast('파일을 읽지 못했습니다. 다른 프로그램에서 열려 있으면 닫고 다시 골라 주세요.', 'error')
    }
  })
  return el
}
