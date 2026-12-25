// 역량 평가: 한 화면 배치, 역량별 추천 직원, 접힌 역량 등록 양식
import { expect, test } from '@playwright/test'
import { loadSample } from './helpers.js'

const height = (page) => page.evaluate(() => document.documentElement.scrollHeight)
const summaryRows = (page) => page.locator('.panel', { hasText: '역량별 요약' }).locator('tbody tr')
const people = (page) => page.locator('.needs-people')
const openTab = async (page, tab, label) => {
  await page.goto(`/#/reviews?tab=${tab}`)
  await expect(page.getByRole('tab', { selected: true })).toHaveText(label)
}

test.beforeEach(async ({ page }) => {
  await loadSample(page)
  await page.setViewportSize({ width: 1280, height: 800 })
})

test('다섯 탭이 PC(1280×800)에서 스크롤 없이 보인다', async ({ page }) => {
  for (const [tab, label] of [['score', '점수 입력'], ['results', '회차 결과'], ['needs', '교육 추천'], ['compare', '전후 비교'], ['setup', '역량 항목·회차']]) {
    await openTab(page, tab, label)
    expect({ tab, fits: await height(page) <= 800 }).toEqual({ tab, fits: true })
  }
})

test('진행 중인 회차와 확정한 회차 모두 점수 입력이 한 화면에 보인다', async ({ page }) => {
  await openTab(page, 'score', '점수 입력')
  for (const cycle of ['2026 하반기 (진행)', '2026 상반기 (확정)']) {
    await page.getByLabel('평가 회차').selectOption({ label: cycle })
    await page.locator('.filters').getByLabel('직원').selectOption({ index: 2 })
    await expect(page.getByRole('form', { name: '역량 점수 입력' })).toBeVisible()
    expect({ cycle, fits: await height(page) <= 800 }).toEqual({ cycle, fits: true })
  }
})

test('많은 직원이 평가된 회차도 한 화면이고, 평균이 높은 순서로 이어진다', async ({ page }) => {
  await openTab(page, 'results', '회차 결과')
  await page.getByLabel('평가 회차').selectOption({ label: '2026 상반기 (확정)' })
  await expect(page.locator('main table')).toHaveCount(2)
  const averages = await page.locator('main tbody tr td:last-child').allInnerTexts()
  expect(averages.length).toBeGreaterThan(20)
  expect(averages.map(Number)).toEqual(averages.map(Number).toSorted((a, b) => b - a))
  expect(await height(page)).toBeLessThanOrEqual(800)
})

test('역량을 누르면 그 역량이 낮은 직원이 나오고, 전체 직원도 볼 수 있다', async ({ page }) => {
  await openTab(page, 'needs', '교육 추천')
  const rows = summaryRows(page)
  for (let i = 0; i < await rows.count(); i += 1) {
    const button = rows.nth(i).getByRole('button')
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    const low = parseInt(await rows.nth(i).locator('td').nth(2).innerText(), 10)
    await expect(people(page).getByRole('heading')).toContainText(`${await button.innerText()}`)
    await expect(people(page).locator('tbody a')).toHaveCount(low)
  }
  await page.getByRole('button', { name: /전체 직원/ }).click()
  await expect(people(page).getByRole('columnheader', { name: '낮은 역량' })).toBeVisible()
  await expect(page.locator('.needs-summary [aria-pressed=true]')).toHaveCount(1)
  expect(await people(page).locator('tbody a').evaluateAll((els) => els.filter((el) => el.getClientRects().length > 1).length)).toBe(0)
})

test('역량 등록 양식은 접혀 있고, 수정을 누르면 펼쳐지며 저장하면 접힌다', async ({ page }) => {
  await openTab(page, 'setup', '역량 항목·회차')
  await expect(page.getByRole('form', { name: '역량 항목 등록' })).toBeHidden()
  await page.getByText('역량 등록', { exact: true }).click()
  await expect(page.getByRole('form', { name: '역량 항목 등록' })).toBeVisible()
  await page.locator('tr', { hasText: '협업' }).getByRole('button', { name: '수정' }).click()
  const form = page.getByRole('form', { name: '역량 항목 수정' })
  await expect(form.getByLabel('역량 이름')).toBeFocused()
  await form.getByLabel('설명').fill('함께 해결')
  await form.getByRole('button', { name: '저장' }).click()
  await expect(form).toHaveCount(0)
  await expect(page.locator('tr', { hasText: '협업' })).toContainText('함께 해결')
})

test('역량 항목 표의 버튼 글자가 꺾이지 않고, 사용 중지한 항목이 표시된다', async ({ page }) => {
  await openTab(page, 'setup', '역량 항목·회차')
  const row = page.locator('tr', { hasText: '협업' })
  for (const width of [1280, 900, 375]) {
    await page.setViewportSize({ width, height: 800 })
    expect((await row.getByRole('button', { name: '수정' }).boundingBox()).height).toBeLessThan(36)
  }
  await row.getByRole('button', { name: '수정' }).click()
  const form = page.getByRole('form', { name: '역량 항목 수정' })
  await form.getByRole('checkbox', { name: '사용 중' }).uncheck()
  await form.getByRole('button', { name: '저장' }).click()
  await expect(row).toContainText('사용 중지')
})
