// 맞추기에 실패했을 때 다시 시도하는 규칙 (Step 2-2)
const DELAYS_MS = [30_000, 60_000, 120_000, 300_000]

// failures: 연속 실패 횟수(1부터)
export const retryDelayMs = (failures) => DELAYS_MS[Math.min(Math.max(failures, 1), DELAYS_MS.length) - 1]

// 다시 해도 결과가 같은 오류: 사용자가 설정을 고치거나 골라야 한다
const NO_RETRY = new Set(['UNAUTHORIZED', 'UNKNOWN_ACTION', 'BAD_REQUEST', 'NEEDS_CHOICE', 'NOT_CONNECTED'])

export const isRetryable = (code) => !NO_RETRY.has(code)

// 보낼 기록이 있는데 이만큼 맞추지 못하면 눈에 띄게 알린다
export const STALE_MS = 24 * 60 * 60 * 1000
