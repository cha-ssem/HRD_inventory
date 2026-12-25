import { h } from './dom.js'
import { whileSaving } from './drafts.js'

export const toast = (message, kind = 'ok') => {
  const box = document.getElementById('toasts')
  if (!box) return
  const item = h('div', { class: `toast toast-${kind}` }, message)
  box.append(item)
  setTimeout(() => item.remove(), kind === 'error' ? 6000 : 3000)
}

// 규칙 함수를 실행하고 결과를 안내한다. 성공하면 true
export const runAction = (store, producer, successMessage) => {
  const result = whileSaving(() => store.apply(producer))
  if (!result.ok) {
    toast(result.error, 'error')
    return false
  }
  if (result.saved === false) toast('브라우저에 저장하지 못했습니다. 백업 파일을 내려받아 두세요.', 'error')
  else if (successMessage) toast(typeof successMessage === 'function' ? successMessage(result.value) : successMessage)
  return true
}

export const confirmDialog = (message, confirmLabel = '확인') => new Promise((resolve) => {
  const dialog = h('dialog', { class: 'dialog' })
  const close = (answer) => {
    dialog.close()
    dialog.remove()
    resolve(answer)
  }
  dialog.append(
    h('p', {}, message),
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'btn', onClick: () => close(false) }, '취소'),
      h('button', { type: 'button', class: 'btn btn-primary', onClick: () => close(true) }, confirmLabel)),
  )
  // Esc로 닫을 때도 창 요소를 남기지 않는다 (2-0 리뷰 L1)
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault()
    close(false)
  })
  document.body.append(dialog)
  dialog.showModal()
})
