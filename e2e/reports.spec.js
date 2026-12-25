// Step 5 의무교육 대장·월간 인사 보고서: 화면, 내려받기, 인쇄 모양
import { expect, test } from '@playwright/test'
import { loadSample } from './helpers.js'

test('의무교육 대장: 과정을 고르면 명단이 나오고 점검 화면과 미이수 인원이 같다', async ({ page }) => {
  await loadSample(page)
  await page.goto('/#/reports')
  const doc = page.getByRole('article', { name: '법정 의무교육 대장' })
  await page.getByLabel('과정').selectOption({ label: '개인정보보호 교육' })
  await expect(doc.getByRole('heading', { level: 2 })).toContainText('개인정보보호 교육')
  await expect(doc.getByRole('columnheader', { name: '서명' })).toBeVisible()
  const incomplete = Number((await doc.locator('[data-stat=incomplete]').innerText()).replace(/\D/g, ''))
  await page.goto('/#/training?tab=mandatory')
  await expect(page.locator('section.panel', { hasText: '개인정보보호 교육' }).locator('.dept-people a')).toHaveCount(incomplete)
})

test('월간 보고서: 달을 바꾸고 특이사항을 적어도 저장하지 않으며, CSV로 내려받는다', async ({ page }) => {
  await loadSample(page)
  await page.goto('/#/reports?tab=monthly')
  const doc = page.getByRole('article', { name: '월간 인사 보고서' })
  await expect(doc).toContainText('현재')
  await doc.getByLabel('특이사항').fill('시험 메모')
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('시험 메모')
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'CSV 내려받기' }).click()])
  expect(download.suggestedFilename()).toMatch(/^월간_인사_보고서_\d{4}-\d{2}\.csv$/)
  await page.getByLabel('연월').selectOption({ index: 1 })
  await expect(doc).toContainText('월말')
  await expect(doc.getByLabel('특이사항')).toHaveValue('')
})

test('인쇄하면 메뉴와 버튼은 빠지고 문서만 남는다', async ({ page }) => {
  await loadSample(page)
  await page.goto('/#/reports')
  await page.evaluate(() => { window.print = () => { document.body.dataset.printed = 'yes' } })
  await page.getByRole('button', { name: /인쇄/ }).click()
  await expect(page.locator('body')).toHaveAttribute('data-printed', 'yes')
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.topbar')).toBeHidden()
  await expect(page.getByRole('button', { name: /인쇄/ })).toBeHidden()
  await expect(page.getByRole('article', { name: '법정 의무교육 대장' })).toBeVisible()
  // 화면 바탕색(회색)이 종이에 찍히지 않는다
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)).toBe('rgb(255, 255, 255)')
})

test('의무교육 과정이 없으면 안내한다', async ({ page }) => {
  await page.goto('/#/reports')
  await expect(page.getByText(/법정 의무교육으로 표시한 과정이 없습니다/)).toBeVisible()
})

test('특이사항이 길어도, 탭을 오간 뒤에도 인쇄할 때 잘리지 않는다', async ({ page }) => {
  await loadSample(page)
  await page.goto('/#/reports?tab=monthly')
  const memo = Array.from({ length: 12 }, (_, i) => `${i + 1}번째 줄`).join('\n')
  await page.getByLabel('특이사항').fill(memo)
  await page.getByRole('button', { name: '의무교육 대장' }).or(page.getByRole('tab', { name: '의무교육 대장' })).click()
  await page.getByRole('button', { name: '월간 인사 보고서' }).or(page.getByRole('tab', { name: '월간 인사 보고서' })).click()
  await page.emulateMedia({ media: 'print' })
  const printed = page.locator('.doc-memo-print')
  await expect(printed).toBeVisible()
  await expect(printed).toContainText('12번째 줄')
  expect(await printed.evaluate((el) => el.scrollHeight <= el.clientHeight)).toBe(true)
  await expect(page.locator('textarea.doc-memo')).toBeHidden()
})

test('근속·퇴사: 이름 없이 숫자만 나오고, CSV로 내려받는다', async ({ page }) => {
  await loadSample(page)
  await page.goto('/#/reports')
  await page.getByRole('tab', { name: '근속·퇴사' }).click()
  const doc = page.getByRole('article', { name: '근속·퇴사 분석' })
  await expect(doc.locator('[data-stat=headcount]')).toHaveText('28명')
  await expect(doc).toContainText('등록하지 않은 옛 퇴사자')
  await expect(doc).not.toContainText(/김하늘|HR-1001/)
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'CSV 내려받기' }).click()])
  expect(download.suggestedFilename()).toMatch(/^근속_퇴사_분석_\d{4}-\d{2}-\d{2}\.csv$/)
})
