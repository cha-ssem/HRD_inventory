// Step 6-3 교육 전후 점수 비교
import { expect, test } from '@playwright/test'
import { loadSample } from './helpers.js'

const row = (page, name) => page.locator('.compare-panel tbody tr', { hasText: name })

test('들은 직원과 듣지 않은 직원의 변화를 나란히 보여 주고, 직원 이름은 나오지 않는다', async ({ page }) => {
  await loadSample(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/#/reviews')
  await page.getByRole('tab', { name: '전후 비교' }).click()
  await expect(page.getByLabel('전 회차')).toHaveValue(/.+/)
  await expect(page.getByLabel('후 회차').locator('option:checked')).toHaveText('2026 상반기')
  const cells = row(page, '안전 수칙 준수').locator('td')
  await expect(cells.nth(1)).toHaveText(/^10명 [\d.]+ → [\d.]+ \([+−]?[\d.]+\)$/)
  await expect(cells.nth(2)).toHaveText(/^17명 [\d.]+ → [\d.]+ \([+−]?[\d.]+\)$/)
  await expect(cells.nth(3)).toHaveText(/^[+−]?[\d.]+$/)
  await expect(row(page, '품질 의식')).toContainText('비교할 수 없음 (각각 5명 이상 필요)')
  await expect(row(page, '협업')).toContainText('맞는 과정 없음')
  await expect(page.locator('main a[href*="employee"]')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(800)
})

test('회차를 확정하면 고를 수 있는 회차가 늘고, 전 회차를 바꾸면 다시 계산한다', async ({ page }) => {
  await loadSample(page)
  await page.goto('/#/reviews?tab=setup')
  await page.locator('tr', { hasText: '2026 하반기' }).getByRole('button', { name: '확정' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '확정' }).click()
  await page.getByRole('tab', { name: '전후 비교' }).click()
  await expect(page.getByLabel('전 회차').locator('option')).toHaveText(['2025 하반기', '2026 상반기'])
  await expect(page.getByLabel('후 회차').locator('option')).toHaveText(['2026 하반기'])
  await expect(row(page, '안전 수칙 준수').locator('td').nth(1)).toHaveText('0명')
  await page.getByLabel('전 회차').selectOption({ label: '2025 하반기' })
  await expect(page.getByLabel('후 회차').locator('option')).toHaveText(['2026 상반기', '2026 하반기'])
  await page.getByLabel('후 회차').selectOption({ label: '2026 상반기' })
  await expect(row(page, '안전 수칙 준수').locator('td').nth(1)).toContainText('10명')
})

test('확정한 회차가 모자라면 안내한다', async ({ page }) => {
  await page.goto('/#/reviews?tab=compare')
  await expect(page.getByText(/확정한 평가 회차가 두 개 있어야/)).toBeVisible()
})

test('휴대폰에서 옆으로 밀지 않아도 양쪽의 변화가 보인다', async ({ page }) => {
  await loadSample(page)
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/#/reviews?tab=compare')
  const others = await row(page, '안전 수칙 준수').locator('td').nth(2).boundingBox()
  const wrap = await page.locator('.compare-panel .table-wrap').boundingBox()
  expect(others.x + others.width).toBeLessThanOrEqual(wrap.x + wrap.width + 1)
})
