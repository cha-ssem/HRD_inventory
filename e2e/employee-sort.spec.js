// 직원 관리: 표 제목을 눌러 정렬
import { expect, test } from '@playwright/test'
import { loadSample } from './helpers.js'

const rows = (page) => page.locator('main tbody tr')
const head = (page, name) => page.locator('main thead th').filter({ hasText: name })
const press = (page, name) => head(page, name).getByRole('button').click()
const column = (page, n) => page.locator(`main tbody tr td:nth-child(${n})`).allInnerTexts()
const status = (page) => page.locator('.employee-filters [name=status]')

test.beforeEach(async ({ page }) => {
  await loadSample(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/#/employees')
  await expect(rows(page)).toHaveCount(28)
})

test('제목을 누르면 오름차순, 내림차순, 처음 순서로 돌고 화살표와 초점이 남는다', async ({ page }) => {
  const original = await column(page, 1)
  await expect(page.locator('main thead [aria-sort]')).toHaveCount(0)
  await press(page, '입사일')
  await expect(head(page, '입사일')).toHaveAttribute('aria-sort', 'ascending')
  await expect(head(page, '입사일').getByRole('button')).toBeFocused()
  const dates = await column(page, 7)
  expect(dates).toEqual(dates.toSorted())
  await page.keyboard.press('Enter')
  await expect(head(page, '입사일')).toHaveAttribute('aria-sort', 'descending')
  expect(await column(page, 7)).toEqual(dates.toReversed())
  await press(page, '입사일')
  await expect(page.locator('main thead [aria-sort]')).toHaveCount(0)
  expect(await column(page, 1)).toEqual(original)
})

test('직급은 설정 순서이고, 필터를 바꾸거나 직원 상세에 다녀와도 정렬이 남는다', async ({ page }) => {
  const ranks = await page.evaluate(() => JSON.parse(localStorage.getItem('hr-web:v1')).ranks)
  const inOrder = async () => {
    const order = (await column(page, 4)).map((r) => ranks.indexOf(r))
    expect(order).toEqual(order.toSorted((a, b) => a - b))
  }
  await press(page, '직급')
  await inOrder()
  await status(page).selectOption('')
  await expect(rows(page)).toHaveCount(30)
  await inOrder()
  await rows(page).first().getByRole('link').click()
  await page.getByRole('link', { name: '목록으로' }).click()
  await expect(head(page, '직급')).toHaveAttribute('aria-sort', 'ascending')
  await page.getByRole('button', { name: '조건 지우기' }).click()
  await expect(rows(page)).toHaveCount(28)
  await expect(page.locator('main thead [aria-sort]')).toHaveCount(0)
})

test('퇴사일로 정렬하고, 퇴사일 칸이 사라지면 그 정렬도 풀린다', async ({ page }) => {
  await status(page).selectOption('')
  await press(page, '퇴사일')
  const dates = await column(page, 8)
  expect(dates.slice(0, 2)).toEqual(dates.slice(0, 2).toSorted())
  expect(new Set(dates.slice(2))).toEqual(new Set(['-']))
  await status(page).selectOption('employed')
  await expect(rows(page)).toHaveCount(28)
  await expect(page.getByRole('button', { name: '조건 지우기' })).toBeHidden()
})

test('휴대폰에서 표를 옆으로 민 채 정렬해도 보던 자리가 남는다', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  const wrap = page.locator('main .table-wrap')
  await wrap.evaluate((el) => { el.scrollLeft = 200 })
  await head(page, '고용 형태').getByRole('button').evaluate((el) => el.click())
  await expect(head(page, '고용 형태')).toHaveAttribute('aria-sort', 'ascending')
  expect(await wrap.evaluate((el) => el.scrollLeft)).toBe(200)
})
