// Step 2-2: 화면 위 연결 상태와 인터넷이 끊겼을 때 다시 보내기
import { expect, test } from '@playwright/test'
import { loadSample } from './helpers.js'
import { connectSheet, createFakeSheet, syncBar } from './sheetHelpers.js'

const addDepartment = async (page, name) => {
  await page.goto('/#/settings?tab=org')
  await page.getByLabel('새 부서 이름').fill(name)
  await page.getByRole('form', { name: '부서 추가' }).getByRole('button', { name: '추가' }).click()
}

test('연결하지 않았으면 상태 줄에 이 PC에만 저장 중이라고 보인다', async ({ page }) => {
  await page.goto('/')
  await expect(syncBar(page)).toContainText('이 PC에만 저장 중')
  await expect(syncBar(page)).not.toContainText('null')
  await syncBar(page).getByRole('link', { name: '시트 연결' }).click()
  await expect(page.getByRole('form', { name: '시트 연결' })).toBeVisible()
})

test('인터넷을 끊고 입력하면 보낼 기록으로 남고, 다시 연결하면 시트에 반영된다 (2-2 완료 기준)', async ({ browser }) => {
  const sheet = createFakeSheet()
  const pcA = await browser.newContext()
  const pcB = await browser.newContext()
  await sheet.attach(pcA)
  await sheet.attach(pcB)
  const a = await pcA.newPage()
  const b = await pcB.newPage()
  await loadSample(a)
  await connectSheet(a)
  await connectSheet(b)
  await expect(syncBar(a)).toContainText('시트와 맞춤')

  await pcA.setOffline(true)
  await expect(syncBar(a)).toContainText('인터넷 끊김')
  await addDepartment(a, '끊긴 동안 입력한 부서')
  await expect(syncBar(a)).toContainText('인터넷 끊김 · 보낼 기록 1건 (연결되면 보냅니다)')
  await expect(syncBar(a)).not.toContainText('null')

  await pcA.setOffline(false)
  await expect(syncBar(a)).toContainText('시트와 맞춤', { timeout: 10_000 })
  await syncBar(b).getByRole('button', { name: '지금 맞추기' }).click()
  await b.goto('/#/settings?tab=org')
  await expect(b.getByLabel('끊긴 동안 입력한 부서 새 이름')).toBeVisible()
  await pcA.close()
  await pcB.close()
})

test('시트가 응답하지 않으면 오류와 다음 시도 시각을 보여 주고, [다시 시도]로 맞춘다', async ({ browser }) => {
  const sheet = createFakeSheet()
  const context = await browser.newContext()
  await sheet.attach(context)
  const page = await context.newPage()
  await loadSample(page)
  await connectSheet(page)
  sheet.fail(500)
  await addDepartment(page, '오류 중 입력')
  await expect(syncBar(page)).toContainText(/시트와 맞추지 못함 · 보낼 기록 1건 · (잠시|\d+분) 뒤 다시 시도/, { timeout: 10_000 })
  await expect(syncBar(page)).toContainText('시트 응답 오류(500)')
  sheet.fail(0)
  await syncBar(page).getByRole('button', { name: '다시 시도' }).click()
  await expect(syncBar(page)).toContainText('시트와 맞춤')
  await context.close()
})
