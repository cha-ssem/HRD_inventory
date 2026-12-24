const LOCK_NAME = 'hr-web-sync'

// 같은 브라우저의 여러 탭이 동시에 시트와 맞추지 않도록 한 탭만 돌린다 (Web Locks).
// wait=false(자동)면 다른 탭이 도는 중일 때 건너뛰고, true(직접 누름)면 끝날 때까지 기다린다.
export const withSyncLeader = (fn, { wait = true } = {}) => {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined
  if (!locks?.request) return fn()
  return locks.request(LOCK_NAME, { ifAvailable: !wait }, (lock) => (lock ? fn() : { ok: true, skipped: true }))
}
