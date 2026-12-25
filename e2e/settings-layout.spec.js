// 설정: 탭 세 개로 나눈 한 화면 배치
import { expect, test } from '@playwright/test'
import { loadSample } from './helpers.js'
import { connectSheet, createFakeSheet } from './sheetHelpers.js'

const TABS = [['data', '시트·데이터', '구글 시트 연결'], ['org', '부서·직급', '직급'], ['leave', '휴가 규칙', '연차 규칙']]
const openTab = async (page, [key, name, heading]) => {
  await page.goto(`/#/settings?tab=${key}`)
  await expect(page.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('heading', { name: heading })).toBeVisible()
}
const height = (page) => page.evaluate(() => document.documentElement.scrollHeight)

test('세 탭이 PC(1280×800)에서 스크롤 없이 보인다', async ({ page }) => {
  await loadSample(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  for (const tab of TABS) {
    await openTab(page, tab)
    expect({ tab: tab[0], fits: await height(page) <= 800 }).toEqual({ tab: tab[0], fits: true })
  }
})

test('시트를 연결한 상태도 스크롤 없이 보이고, 연결 상태가 바뀌어도 보던 탭에 머문다', async ({ context, page }) => {
  const sheet = createFakeSheet()
  await sheet.attach(context)
  await loadSample(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await connectSheet(page)
  await expect(page.locator('main').getByRole('button', { name: '연결 끊기' })).toBeVisible()
  expect(await height(page)).toBeLessThanOrEqual(800)
  await openTab(page, TABS[2])
  await page.getByLabel('최대 일수').fill('24')
  await page.locator('.syncbar').getByRole('button', { name: '지금 맞추기' }).click()
  await expect(page.getByRole('tab', { name: '휴가 규칙' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByLabel('최대 일수')).toHaveValue('24')
})

test('사용을 중지한 부서만 표시되고, 다시 사용할 수 있다', async ({ page }) => {
  await loadSample(page)
  await openTab(page, TABS[1])
  const row = page.locator('tr', { has: page.getByLabel('빈 부서 새 이름') })
  // 재직 중인 직원이 있는 부서는 사용 중지할 수 없어서 새로 만든다
  await page.getByLabel('새 부서 이름').fill('빈 부서')
  await page.getByRole('form', { name: '부서 추가' }).getByRole('button', { name: '추가' }).click()
  await expect(row).toBeVisible()
  await expect(page.locator('main .badge')).toHaveCount(0)
  await row.getByRole('button', { name: '사용 중지' }).click()
  await expect(row.locator('.badge')).toHaveText('사용 중지')
  await expect(page.locator('main .badge')).toHaveCount(1)
  await row.getByRole('button', { name: '다시 사용' }).click()
  await expect(page.locator('main .badge')).toHaveCount(0)
})

test('처음에는 시트·데이터가 열리고, 부서를 만들라는 안내는 부서·직급 탭으로 간다', async ({ page }) => {
  await page.goto('/#/settings')
  await expect(page.getByRole('tab', { name: '시트·데이터' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByLabel('새 부서 이름')).toHaveCount(0)
  await page.goto('/#/employees')
  await page.locator('main').getByRole('link', { name: '설정' }).click()
  await expect(page.getByLabel('새 부서 이름')).toBeVisible()
})
