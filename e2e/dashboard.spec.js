// Step 5 대시보드 재설계: 질문 3개
import { expect, test } from '@playwright/test'
import { loadSample } from './helpers.js'

test.beforeEach(async ({ page }) => {
  await loadSample(page)
  await page.goto('/#/')
})

test('질문 3개가 보이고 부서별 인원 표는 없다. 휴가 종류는 드러나지 않는다', async ({ page }) => {
  for (const name of ['이번 주에 챙겨야 할 일은?', '휴가가 몰리는 주는?', '지각·결근이 늘어난 부서는?']) {
    await expect(page.getByRole('heading', { name })).toBeVisible()
  }
  await expect(page.getByRole('heading', { name: /부서별 인원/ })).toHaveCount(0)
  await expect(page.locator('main')).not.toContainText(/병가|연차|반차/)
})

test('막대를 누르면 그 주에 쉬는 사람이 나오고, 다시 누르면 닫힌다', async ({ page }) => {
  const bar = page.locator('.week-bar.peak').first()
  const count = Number(await bar.locator('.week-count').innerText())
  await bar.click()
  await expect(bar).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.week-people tbody tr')).toHaveCount(count)
  await bar.click()
  await expect(page.locator('.week-people tbody')).toHaveCount(0)
})

test('할 일과 부서를 누르면 해당 화면으로 간다', async ({ page }) => {
  await page.locator('.todo a').first().click()
  await expect(page).toHaveURL(/#\/training\?tab=mandatory/)
  await page.goto('/#/')
  await page.getByRole('main').getByRole('link', { name: '품질', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('부서 현황: 품질')
})

test('휴대폰 폭에서도 화면이 옆으로 넘치지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await expect(page.locator('.week-bar')).toHaveCount(8)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
})
