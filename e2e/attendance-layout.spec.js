// 근태·휴가: 한 화면 배치, 좌우로 나눈 표, 최근 10건
import { expect, test } from '@playwright/test'
import { loadSample } from './helpers.js'

const TABS = [['attendance', '근태 입력'], ['leave', '휴가 입력'], ['monthly', '월별 현황'], ['balance', '연차 잔여']]
const records = (page) => page.locator('.record-list')
const names = (page) => page.locator('main tbody tr td:first-child').allInnerTexts()

test.beforeEach(async ({ page }) => {
  await loadSample(page)
  await page.setViewportSize({ width: 1280, height: 800 })
})

test('네 탭 모두 PC(1280×800)에서 스크롤 없이 보인다', async ({ page }) => {
  for (const [tab, label] of TABS) {
    await page.goto(`/#/attendance?tab=${tab}`)
    await expect(page.getByRole('tab', { selected: true })).toHaveText(label)
    const height = await page.evaluate(() => document.documentElement.scrollHeight)
    expect({ tab, fits: height <= 800 }).toEqual({ tab, fits: true })
  }
})

test('기록은 최근 10건을 먼저 보이고, 더 보기로 이어 본다', async ({ page }) => {
  for (const tab of ['attendance', 'leave']) {
    await page.goto(`/#/attendance?tab=${tab}`)
    const rows = records(page).locator('tbody tr')
    await expect(rows).toHaveCount(10)
    await records(page).getByRole('button', { name: '30건 더 보기' }).click()
    await expect(rows).toHaveCount(40)
  }
})

test('월별 현황과 연차 잔여는 좌우로 나눠도 빠지거나 겹치는 직원이 없고, 좁은 화면에서는 한 줄이다', async ({ page }) => {
  const count = await page.evaluate(() => JSON.parse(localStorage.getItem('hr-web:v1')).employees.filter((e) => e.status !== '퇴사').length)
  for (const tab of ['monthly', 'balance']) {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto(`/#/attendance?tab=${tab}`)
    await expect(page.getByRole('tab', { selected: true })).toHaveText(tab === 'monthly' ? '월별 현황' : '연차 잔여')
    await expect(page.locator('main table')).toHaveCount(2)
    const split = await names(page)
    expect(new Set(split).size).toBe(count)
    expect(split).toHaveLength(count)
    await page.setViewportSize({ width: 900, height: 800 })
    await expect(page.locator('main table')).toHaveCount(1)
    expect(await names(page)).toEqual(split)
  }
})

test('부서를 골라 줄이 적으면 표를 나누지 않는다', async ({ page }) => {
  await page.goto('/#/attendance?tab=monthly')
  await page.locator('.filters').getByLabel('부서').selectOption({ label: '생산' })
  await expect(page.locator('main table')).toHaveCount(1)
})

test('오늘 휴가는 입력 칸 아래에 이름과 종류로 나온다', async ({ page }) => {
  await page.goto('/#/attendance?tab=leave')
  const panel = page.locator('.panel', { hasText: '오늘 휴가' })
  await expect(panel.locator('li')).toHaveCount(2)
  await expect(panel.locator('li').first()).toContainText('연차')
})

test('휴대폰에서 탭이 한 줄이고, 연차 잔여를 옆으로 밀지 않아도 본다', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/#/attendance?tab=balance')
  const tops = await page.getByRole('tab').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)))
  expect(new Set(tops).size).toBe(1)
  const box = await page.getByRole('columnheader', { name: '잔여', exact: true }).boundingBox()
  expect(box.x + box.width).toBeLessThanOrEqual(375 - 12)
})
