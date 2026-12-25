// Step 2-3 완료 기준: 두 PC에서 같은 직원을 동시에 고치면 안내하고, 다른 PC 기록을 덮어쓰지 않는다
import { expect, test } from '@playwright/test'
import { loadSample } from './helpers.js'
import { connectSheet, createFakeSheet, syncBar } from './sheetHelpers.js'

const editJob = async (page, empId, job) => {
  await page.goto(`/#/employee?id=${empId}`)
  await page.getByRole('button', { name: '정보 수정' }).click()
  const form = page.getByRole('form', { name: '직원 정보 수정' })
  await form.getByLabel('직무').fill(job)
  await form.getByRole('button', { name: '저장' }).click()
}

const syncNow = async (page) => {
  await page.goto('/#/settings')
  await page.locator('main').getByRole('button', { name: '지금 맞추기' }).click()
  await expect(page.getByText(/시트와 맞췄습니다. 받음/)).toBeVisible()
}

const jobOf = async (page, empId) => {
  await page.goto(`/#/employee?id=${empId}`)
  // 양식은 접혀 있어도 저장된 값을 담고 있다
  return page.getByRole('form', { name: '직원 정보 수정', includeHidden: true }).getByLabel('직무').inputValue()
}

test('두 PC가 같은 직원을 고치면 뒤에 맞춘 PC에 안내하고, 고른 대로 두 PC를 맞춘다', async ({ browser }) => {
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
  const empId = await a.evaluate(() => JSON.parse(localStorage.getItem('hr-web:v1')).employees[0].id)

  await editJob(a, empId, 'A PC 직무')
  await editJob(b, empId, 'B PC 직무')
  await syncNow(a)
  await b.goto('/#/settings')
  await b.locator('main').getByRole('button', { name: '지금 맞추기' }).click()

  // 안내: 알림, 상태 줄, 설정의 비교 표
  await expect(b.getByText(/다른 PC에서 먼저 고친 기록과 겹친 것이 1건 있습니다/)).toBeVisible()
  await expect(syncBar(b)).toContainText('다른 PC와 겹친 기록 1건')
  await b.goto('/#/settings?tab=leave')
  await expect(b.getByRole('tab', { name: '시트·데이터 (겹침 1건)' })).toBeVisible()
  await b.goto('/#/settings')
  const card = b.getByRole('article')
  await expect(card).toContainText('직원 ·')
  const row = card.getByRole('row', { name: /직무/ })
  await expect(row).toContainText('A PC 직무')
  await expect(row).toContainText('B PC 직무')
  // 덮어쓰지 않음: B에도 먼저 올린 A 내용이 보인다
  expect(await jobOf(b, empId)).toBe('A PC 직무')

  // B 사용자가 자기 내용을 고르면 두 PC 모두 B 내용
  await b.goto('/#/settings')
  await b.getByRole('button', { name: '이 PC 내용으로 바꾸기' }).click()
  await b.getByRole('dialog').getByRole('button', { name: '이 PC 내용으로 바꾸기' }).click()
  await expect(b.getByRole('article')).toHaveCount(0)
  // 앞의 「맞췄습니다」 문구가 남아 있을 수 있어, 맞추기를 다시 누르며 결과를 기다린다
  const settled = async (page) => {
    await syncNow(page)
    return jobOf(page, empId)
  }
  await expect.poll(async () => { await settled(b); return settled(a) }, { timeout: 15_000 }).toBe('B PC 직무')
  expect(await jobOf(b, empId)).toBe('B PC 직무')
  await pcA.close()
  await pcB.close()
})

test('[시트 내용 그대로 두기]를 고르면 이 PC 내용을 버리고 안내가 사라진다', async ({ browser }) => {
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
  const empId = await a.evaluate(() => JSON.parse(localStorage.getItem('hr-web:v1')).employees[0].id)
  await editJob(a, empId, 'A PC 직무')
  await editJob(b, empId, 'B PC 직무')
  await syncNow(a)
  await b.goto('/#/settings')
  await b.locator('main').getByRole('button', { name: '지금 맞추기' }).click()
  await b.getByRole('button', { name: '시트 내용 그대로 두기' }).click()
  await b.getByRole('dialog').getByRole('button', { name: '시트 내용 그대로 두기' }).click()
  await expect(b.getByRole('article')).toHaveCount(0)
  await expect(syncBar(b)).not.toContainText('겹친 기록')
  expect(await jobOf(b, empId)).toBe('A PC 직무')
  await pcA.close()
  await pcB.close()
})
