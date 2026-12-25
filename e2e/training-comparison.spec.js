// Step 6-3 교육 전후 점수 비교
import { expect, test } from '@playwright/test'
import { loadSample } from './helpers.js'

const row = (page, name) => page.locator('.needs-table tbody tr', { hasText: name })

test('들은 직원과 듣지 않은 직원의 변화를 나란히 보여 주고, 역량을 누르기 전에는 직원 이름이 나오지 않는다', async ({ page }) => {
  await loadSample(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/#/reviews')
  await page.getByRole('tab', { name: '교육 추천·전후 비교' }).click()
  await expect(page.getByLabel('전 회차')).toHaveValue(/.+/)
  await expect(page.getByLabel('후 회차').locator('option:checked')).toHaveText('2026 상반기')
  const cells = row(page, '안전 수칙 준수').locator('td')
  await expect(cells.nth(4)).toHaveText(/^10명 [\d.]+ → [\d.]+ \([+−]?[\d.]+\)$/)
  await expect(cells.nth(5)).toHaveText(/^17명 [\d.]+ → [\d.]+ \([+−]?[\d.]+\)$/)
  await expect(cells.nth(6)).toHaveText(/^[+−]?[\d.]+$/)
  await expect(row(page, '품질 의식')).toContainText('비교할 수 없음')
  await expect(row(page, '협업')).toContainText('맞는 과정 없음')
  await expect(page.locator('main a[href*="employee"]')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(800)
  await expect(page.getByText(/교육 덕분이라고 단정할 수는 없습니다/)).toBeVisible()
  await expect(page.getByText(/평가 기간 중에 이수한 직원은/)).toBeHidden()
  await page.getByText('계산 방법', { exact: true }).click()
  await expect(page.getByText(/평가 기간 중에 이수한 직원은/)).toBeVisible()
})

test('회차를 확정하면 고를 수 있는 회차가 늘고, 전 회차를 바꾸면 다시 계산한다', async ({ page }) => {
  await loadSample(page)
  await page.goto('/#/reviews?tab=setup')
  await page.locator('tr', { hasText: '2026 하반기' }).getByRole('button', { name: '확정' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '확정' }).click()
  await page.getByRole('tab', { name: '교육 추천·전후 비교' }).click()
  await expect(page.getByLabel('전 회차').locator('option')).toHaveText(['2025 하반기', '2026 상반기'])
  await expect(page.getByLabel('후 회차').locator('option')).toHaveText(['2026 하반기'])
  await expect(row(page, '안전 수칙 준수').locator('td').nth(4)).toHaveText('0명')
  await page.getByLabel('전 회차').selectOption({ label: '2025 하반기' })
  await expect(page.getByLabel('후 회차').locator('option')).toHaveText(['2026 상반기', '2026 하반기'])
  await page.getByLabel('후 회차').selectOption({ label: '2026 상반기' })
  await expect(row(page, '안전 수칙 준수').locator('td').nth(4)).toContainText('10명')
})

test('비교할 회차가 모자라면 안내하고, 교육 추천은 그대로 나온다', async ({ page }) => {
  await loadSample(page)
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('hr-web:v1'))
    localStorage.setItem('hr-web:v1', JSON.stringify({ ...data, cycles: data.cycles.map((c) => (c.name === '2025 하반기' ? { ...c, status: '진행' } : c)) }))
  })
  await page.reload()
  await page.goto('/#/reviews?tab=compare')
  await expect(page.getByText(/확정한 평가 회차가 두 개 있어야/)).toBeVisible()
  await expect(page.getByLabel('전 회차')).toHaveCount(0)
  await expect(row(page, '안전 수칙 준수')).toContainText('지게차 안전운전')
})

test('휴대폰에서 표를 옆으로 밀어도 역량 이름이 남는다', async ({ page }) => {
  await loadSample(page)
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/#/reviews?tab=compare')
  await page.locator('.needs-table .table-wrap').evaluate((el) => { el.scrollLeft = el.scrollWidth })
  const [name, last, wrap] = await page.evaluate(() => ['tbody td', 'tbody td:last-child', '.table-wrap'].map((q) => document.querySelector(`.needs-table ${q}`).getBoundingClientRect()).map(({ left, right }) => ({ left: Math.round(left), right: Math.round(right) })))
  expect(name.left).toBe(wrap.left)
  expect(last.right).toBeLessThanOrEqual(wrap.right + 1)
})
