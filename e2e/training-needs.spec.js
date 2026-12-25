// Step 6-1 역량 차이 → 교육 추천
import { expect, test } from '@playwright/test'
import { loadSample } from './helpers.js'

const summary = (page, name) => page.locator('.panel', { hasText: '역량별 요약' }).locator('tbody tr', { hasText: name })

test('과정에 키우는 역량을 연결하면 추천에 나온다', async ({ page }) => {
  await loadSample(page)
  await page.goto('/#/reviews?tab=needs')
  await expect(summary(page, '협업')).toContainText('맞는 과정 없음')
  await page.goto('/#/courses')
  await page.locator('tbody tr', { hasText: '신임 관리자 과정' }).getByRole('button', { name: '수정' }).click()
  const form = page.getByRole('form', { name: '교육과정 수정' })
  await expect(form.getByRole('checkbox', { name: '팀 운영' })).toBeChecked()
  await form.getByRole('checkbox', { name: '협업' }).check()
  await form.getByRole('button', { name: '저장' }).click()
  await expect(page.locator('tbody tr', { hasText: '신임 관리자 과정' })).toContainText('협업')
  await page.goto('/#/reviews?tab=needs')
  await expect(summary(page, '협업')).toContainText('신임 관리자 과정')
})

test('확정한 평가가 없으면 안내한다', async ({ page }) => {
  await page.goto('/#/reviews?tab=needs')
  await expect(page.getByText(/확정한 평가가 없습니다/)).toBeVisible()
})

test('평가 점수가 대시보드와 부서 현황에는 나오지 않는다', async ({ page }) => {
  await loadSample(page)
  for (const path of ['/#/', '/#/departments']) {
    await page.goto(path)
    await expect(page.locator('main')).not.toContainText(/역량|추천/)
    await expect(page.locator('main a[href*="reviews"]')).toHaveCount(0)
  }
})
