// Step 2-1 완료 기준: 두 PC(브라우저 두 개)가 같은 시트에 연결하면 같은 숫자가 보인다
// 시트는 실제 Apps Script 코드(apps-script/*.gs)를 가짜 Google 서비스 위에서 돌린 것이다.
import { expect, test } from '@playwright/test'
import { loadSample, stat } from './helpers.js'
import { connectSheet as connect, createFakeSheet } from './sheetHelpers.js'

const syncNow = async (page) => {
  await page.goto('/#/settings')
  await page.locator('main').getByRole('button', { name: '지금 맞추기' }).click()
  await expect(page.getByText(/시트와 맞췄습니다. 받음/)).toBeVisible()
}

const dashboardNumbers = async (page) => {
  await page.goto('/')
  return Promise.all(['재직 인원', '이번 달 입사', '오늘 휴가', '의무교육 미이수'].map((label) => stat(page, label).innerText()))
}

test('PC 두 대가 같은 시트에 연결하면 같은 숫자를 보고, 한쪽 입력이 다른 쪽에 나타난다', async ({ browser }) => {
  const sheet = createFakeSheet()
  const pcA = await browser.newContext()
  const pcB = await browser.newContext()
  await sheet.attach(pcA)
  await sheet.attach(pcB)
  const a = await pcA.newPage()
  const b = await pcB.newPage()

  await loadSample(a)
  await connect(a)
  await expect(a.getByText(/시트와 맞췄습니다. 받음 0건 · 보냄 \d+건/)).toBeVisible()
  await connect(b)
  await expect(b.getByText(/시트와 맞췄습니다. 받음 \d+건 · 보냄 0건/)).toBeVisible()
  expect(await dashboardNumbers(b)).toEqual(await dashboardNumbers(a))

  await a.goto('/#/settings?tab=org')
  await a.getByLabel('새 부서 이름').fill('A PC에서 추가')
  await a.getByRole('form', { name: '부서 추가' }).getByRole('button', { name: '추가' }).click()
  await syncNow(a)
  await syncNow(b)
  await b.goto('/#/settings?tab=org')
  await expect(b.getByLabel('A PC에서 추가 새 이름')).toBeVisible()
  await pcA.close()
  await pcB.close()
})

test('시트와 이 PC에 모두 데이터가 있으면 고르게 하고, [시트 데이터 받기]로 맞춘다', async ({ browser }) => {
  const sheet = createFakeSheet()
  const pcA = await browser.newContext()
  const pcB = await browser.newContext()
  await sheet.attach(pcA)
  await sheet.attach(pcB)
  const a = await pcA.newPage()
  const b = await pcB.newPage()
  await loadSample(a)
  await connect(a)
  await expect(a.getByText(/시트와 맞췄습니다/).first()).toBeVisible()

  await b.goto('/#/settings?tab=org')
  await b.getByLabel('새 부서 이름').fill('B PC 부서')
  await b.getByRole('form', { name: '부서 추가' }).getByRole('button', { name: '추가' }).click()
  await connect(b)
  await expect(b.getByText(/시트에 기록 \d+건이 있고, 이 PC에도 데이터가 있습니다/)).toBeVisible()
  await b.getByRole('button', { name: '시트 데이터 받기 (이 PC 데이터 대신)' }).click()
  await b.getByRole('dialog').getByRole('button', { name: '시트 데이터 받기' }).click()
  await expect(b.getByText(/시트와 맞췄습니다/).first()).toBeVisible()
  expect(await dashboardNumbers(b)).toEqual(await dashboardNumbers(a))
  await pcA.close()
  await pcB.close()
})

test('주소 형식이 틀리면 연결하지 않고 알린다', async ({ page }) => {
  await page.goto('/#/settings')
  const form = page.getByRole('form', { name: '시트 연결' })
  await form.getByLabel('Apps Script 웹 앱 주소').fill('https://example.com/exec')
  await form.getByLabel('접속 키').fill('k'.repeat(32))
  await form.getByRole('button', { name: '연결' }).click()
  await expect(page.getByText(/Apps Script 웹 앱 주소\(https/)).toBeVisible()
  await expect(form).toBeVisible()
})
