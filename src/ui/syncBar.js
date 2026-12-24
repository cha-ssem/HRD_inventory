// 모든 화면 위에 보이는 시트 연결 상태 (Step 2-2)
import { barView } from '../sync/statusView.js'
import { clear, h } from './dom.js'
import { toast } from './feedback.js'

const run = async (sync) => {
  const result = await sync.syncNow()
  if (result?.ok) toast('시트와 맞췄습니다.')
  else if (result?.error) toast(result.error, 'error')
}

const actionButton = (view, sync) => {
  if (view.action === 'settings') return h('a', { class: 'syncbar-action', href: '#/settings' }, view.actionLabel)
  if (view.action === 'sync') return h('button', { type: 'button', class: 'syncbar-action', onClick: () => run(sync) }, view.actionLabel)
  return null
}

export const renderSyncBar = (el, sync, nowMs = Date.now()) => {
  const view = barView(sync.getStatus(), nowMs)
  el.className = `syncbar syncbar-${view.tone}`
  el.title = view.detail ?? ''
  const parts = [
    h('span', { class: 'syncbar-dot', 'aria-hidden': 'true' }),
    h('span', { class: 'syncbar-text' }, view.text),
    view.detail ? h('span', { class: 'syncbar-detail' }, view.detail) : null,
    actionButton(view, sync),
  ]
  clear(el).append(...parts.filter(Boolean))
}
