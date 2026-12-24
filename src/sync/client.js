const DEFAULT_TIMEOUT_MS = 30_000

// Apps Script 웹 앱은 사전 요청(OPTIONS)을 받지 못하므로 text/plain POST(단순 요청)로 보낸다
export const createSyncClient = ({ url, token, fetchImpl = globalThis.fetch?.bind(globalThis), timeoutMs = DEFAULT_TIMEOUT_MS }) => {
  const send = async (action, payload) => {
    const controller = typeof AbortController === 'function' ? new AbortController() : null
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null
    try {
      return await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ ...payload, action, token }),
        redirect: 'follow',
        signal: controller?.signal,
      })
    } finally {
      if (timer) clearTimeout(timer)
    }
  }

  const request = async (action, payload = {}) => {
    const response = await send(action, payload).catch((error) => ({ failed: error }))
    if (response.failed) {
      const timedOut = response.failed?.name === 'AbortError'
      return { ok: false, code: 'NETWORK', error: timedOut ? '시트 응답이 늦어 중단했습니다. 인터넷 연결을 확인해 주세요.' : '구글 시트에 연결할 수 없습니다. 인터넷 연결을 확인해 주세요.' }
    }
    if (!response.ok) return { ok: false, code: 'HTTP', error: `시트 응답 오류(${response.status})입니다. 배포 주소를 확인해 주세요.` }
    return response.json().catch(() => ({ ok: false, code: 'BAD_RESPONSE', error: '시트 응답을 읽을 수 없습니다. 웹 앱 배포의 액세스 권한이 「모든 사용자」인지 확인해 주세요.' }))
  }
  return { request }
}
