// 설문 메일을 10명씩 나눠 보낸다. 서버는 시트의 주소로 보내므로, 먼저 이 PC의 변경을 모두 시트에 보낸다
export const MAIL_BATCH = 10
const NOT_SYNCED = '이 PC의 변경을 아직 시트에 보내지 못해 메일을 보내지 않았습니다. 화면 위 상태 줄을 확인한 뒤 다시 시도해 주세요.'

const syncAll = async (sync) => {
  await sync.syncNow()
  // 이미 맞추던 중이었으면 그 뒤에 바뀐 기록이 남아 있을 수 있다
  if (sync.getStatus().pending !== 0) await sync.syncNow()
  return sync.getStatus().pending === 0
}

// onSent: 한 묶음을 보낼 때마다 보낸 직원 번호를 알린다. 중간에 끊겨도 앞에서 보낸 것은 기록에 남는다
export const sendSurveyMails = async (sync, { surveyId, requestId, recipients }, onSent) => {
  if (!sync.getStatus().connected) return { ok: false, sent: 0, failed: [], error: '구글 시트를 연결해야 메일을 보낼 수 있습니다.' }
  if (!(await syncAll(sync))) return { ok: false, sent: 0, failed: [], error: NOT_SYNCED }
  const batches = Array.from({ length: Math.ceil(recipients.length / MAIL_BATCH) }, (_, i) => recipients.slice(i * MAIL_BATCH, (i + 1) * MAIL_BATCH))
  return batches.reduce(async (previous, batch) => {
    const total = await previous
    if (!total.ok) return total
    const result = await sync.sendSurveyMail({ surveyId, requestId, recipients: batch })
    if (!result.ok) return { ...total, ok: false, error: result.error }
    if (result.sent.length) onSent(result.sent)
    return { ok: true, sent: total.sent + result.sent.length, failed: [...total.failed, ...result.failed], remaining: result.remaining }
  }, Promise.resolve({ ok: true, sent: 0, failed: [] }))
}
