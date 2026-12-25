// 근태·휴가: 한 화면 배치, 한 단으로 이어지는 표, 최근 10건
import { expect, test } from '@playwright/test'
import { loadSample } from './helpers.js'

const TABS = [['attendance', '근태 입력'], ['leave', '휴가 입력']]
const records = (page) => page.locator('.record-list')
const names = (page) => page.locator('main tbody tr td:first-child').allInnerTexts()

test.beforeEach(async ({ page }) => {
  await loadSample(page)
  await page.setViewportSize({ width: 1280, height: 800 })
})

test('입력 탭은 PC(1280×800)에서 스크롤 없이 보인다', async ({ page }) => {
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

test('월별 근태와 연차가 직원마다 한 줄에 나오고, 내려도 제목 두 줄이 메뉴 아래에 남는다', async ({ page }) => {
  const count = await page.evaluate(() => JSON.parse(localStorage.getItem('hr-web:v1')).employees.filter((e) => e.status !== '퇴사').length)
  await page.goto('/#/attendance?tab=monthly')
  await expect(page.getByRole('tab')).toHaveText(['월별 현황·연차', '근태 입력', '휴가 입력'])
  await expect(page.locator('main table')).toHaveCount(1)
  await expect(page.locator('main thead tr').last().locator('th')).toHaveText(['이름', '부서', '지각', '조퇴', '결근', '출장', '교육', '휴가', '발생', '사용', '잔여', '연차 기간'])
  const shown = await names(page)
  expect(new Set(shown).size).toBe(shown.length)
  expect(shown.length).toBeGreaterThanOrEqual(count)
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  // 묶음 제목은 메뉴 바로 아래, 항목 제목은 그 바로 아래
  const gaps = () => page.evaluate(() => {
    const [group, heads] = [...document.querySelectorAll('main thead tr')].map((tr) => tr.lastElementChild.getBoundingClientRect())
    return Math.max(Math.abs(group.top - document.querySelector('.topbar').getBoundingClientRect().bottom), Math.abs(heads.top - group.bottom))
  })
  await expect.poll(gaps).toBeLessThanOrEqual(1)
})

test('메뉴에서 들어오면 맨 앞의 월별 현황·연차가 열린다', async ({ page }) => {
  await page.getByRole('navigation').getByRole('link', { name: '근태·휴가' }).click()
  await expect(page.getByRole('tab', { selected: true })).toHaveText('월별 현황·연차')
  await expect(page.getByRole('tab').first()).toHaveAttribute('aria-selected', 'true')
})

test('달을 바꾸면 근태만 바뀌고 연차는 오늘 기준 그대로다', async ({ page }) => {
  await page.goto('/#/attendance?tab=monthly')
  const read = () => page.locator('main tbody tr').first().locator('td').allInnerTexts()
  const before = await read()
  await page.locator('.filters').getByLabel('월').fill('2020-01')
  await expect(page.locator('main thead tr').first()).toContainText('2020년 1월 근태')
  const after = await read()
  expect(after.slice(2, 8)).toEqual(['', '', '', '', '', ''])
  expect(after.slice(8)).toEqual(before.slice(8))
})

test('직원 상세의 연차 카드와 예전 연차 잔여 주소가 새 화면으로 이어진다', async ({ page }) => {
  await page.goto('/#/attendance?tab=balance')
  await expect(page.getByRole('tab', { selected: true })).toHaveText('월별 현황·연차')
  await page.locator('main tbody a').first().click()
  await page.locator('.stat', { hasText: '연차 잔여' }).click()
  await expect(page.getByRole('tab', { selected: true })).toHaveText('월별 현황·연차')
})

test('오늘 휴가는 입력 칸 아래에 이름과 종류로 나온다', async ({ page }) => {
  await page.goto('/#/attendance?tab=leave')
  const panel = page.locator('.panel', { hasText: '오늘 휴가' })
  await expect(panel.locator('li')).toHaveCount(2)
  await expect(panel.locator('li').first()).toContainText('연차')
})

test('휴대폰에서 탭이 한 줄이고, 표를 옆으로 밀어도 이름이 남는다', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/#/attendance?tab=monthly')
  const tops = await page.getByRole('tab').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)))
  expect(new Set(tops).size).toBe(1)
  await page.locator('main .table-wrap').evaluate((el) => { el.scrollIntoView(); window.scrollBy(0, -200); el.scrollLeft = el.scrollWidth })
  await expect(page.locator('main tbody a').first()).toBeInViewport({ ratio: 1 })
  const [name, wrap] = await page.evaluate(() => ['main tbody td', 'main .table-wrap'].map((q) => Math.round(document.querySelector(q).getBoundingClientRect().left)))
  expect(name).toBe(wrap)
})
