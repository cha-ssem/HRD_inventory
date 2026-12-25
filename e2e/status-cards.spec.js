// 월별 현황·연차의 요약 카드
import { expect, test } from '@playwright/test'
import { loadSample } from './helpers.js'

const rows = (page) => page.locator('main tbody tr')
const card = (page, name) => page.locator('.stats').getByRole('button', { name })
const column = (page, n) => page.locator(`main tbody tr td:nth-child(${n})`).allInnerTexts()
const sum = (texts) => texts.reduce((total, t) => total + Number(t || 0), 0)

test.beforeEach(async ({ page }) => {
  await loadSample(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/#/attendance')
  await expect(rows(page).nth(20)).toBeVisible()
})

test('카드 숫자가 표의 합과 같고, 높이가 다른 화면의 카드와 같다', async ({ page }) => {
  await expect(page.locator('.stat')).toHaveCount(4)
  const issues = sum([...await column(page, 3), ...await column(page, 4), ...await column(page, 5)])
  await expect(card(page, '지각·조퇴·결근').locator('.stat-value')).toHaveText(`${issues}건`)
  await expect(card(page, '휴가 사용').locator('.stat-value')).toHaveText(`${sum(await column(page, 8))}일`)
  const heights = await page.locator('.stat').evaluateAll((els) => els.map((el) => el.offsetHeight))
  expect(heights).toEqual([98, 98, 98, 98])
})

test('카드를 누르면 해당 직원만 나오고, 다시 누르면 전체로 돌아온다', async ({ page }) => {
  // 두 직원의 연차 기간이 20일, 40일 뒤에 끝나게 한다
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('hr-web:v1'))
    const hired = (days) => { const d = new Date(); d.setDate(d.getDate() + days); return `2015-${String(d.getMonth() + 1).padStart(2, '0')}-${String(Math.min(d.getDate(), 28)).padStart(2, '0')}` }
    const picked = data.employees.filter((e) => e.status === '재직').slice(0, 2).map((e) => e.id)
    localStorage.setItem('hr-web:v1', JSON.stringify({ ...data, employees: data.employees.map((e) => (picked.includes(e.id) ? { ...e, hireDate: hired(picked[0] === e.id ? 40 : 20) } : e)) }))
  })
  await page.reload()
  await expect(rows(page).nth(20)).toBeVisible()
  const all = await rows(page).count()
  for (const name of ['연차 초과', '곧 없어질 연차']) {
    const people = Number.parseInt(await card(page, name).locator('.stat-value').innerText(), 10)
    expect(people).toBeGreaterThan(0)
    await card(page, name).click()
    await expect(card(page, name)).toHaveAttribute('aria-pressed', 'true')
    await expect(card(page, name)).toBeFocused()
    await expect(rows(page)).toHaveCount(people)
  }
  const ends = (await column(page, 12)).map((t) => t.split(' ~ ')[1])
  expect(ends).toEqual(ends.toSorted())
  // 끝나는 날 옆의 남은 날이 날짜와 맞고, 카드 기준인 60일 안이다
  const today = new Date(new Date().toDateString())
  for (const text of ends) {
    const [, y, m, d, left] = text.match(/^(\d+)-(\d+)-(\d+) \((\d+)일 남음\)$/)
    expect(Number(left)).toBe(Math.round((new Date(y, m - 1, d) - today) / 86_400_000))
    expect(Number(left)).toBeLessThanOrEqual(60)
  }
  await card(page, '곧 없어질 연차').click()
  await expect(rows(page)).toHaveCount(all)
  await expect(page.locator('.stat[aria-pressed=true]')).toHaveCount(0)
})

test('근태와 연차가 카드 2번과 3번 사이에서 나뉘고, 카드를 눌러도 열 너비가 그대로다', async ({ page }) => {
  const lefts = () => page.locator('main thead tr').last().locator('th').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().left)))
  const before = await lefts()
  const [second, third] = await page.locator('.stat').evaluateAll((els) => [els[1].getBoundingClientRect().right, els[2].getBoundingClientRect().left])
  expect(before[8]).toBeGreaterThanOrEqual(second)
  expect(before[8]).toBeLessThanOrEqual(third)
  // 근태 여섯 칸은 너비가 같다
  const widths = before.slice(3, 9).map((left, i) => left - before[i + 2])
  expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(1)
  for (const name of ['연차 초과', '지각·조퇴·결근']) {
    await card(page, name).click()
    await expect(card(page, name)).toHaveAttribute('aria-pressed', 'true')
    expect(await lefts()).toEqual(before)
  }
})

test('휴대폰에서 카드 안의 글자가 카드 밖으로 넘치지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  const over = await page.locator('.stat').evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth).length)
  expect(over).toBe(0)
})

test('「기록 있는 직원만」과 카드는 함께 걸리지 않고, 부서를 고르면 카드 숫자도 바뀐다', async ({ page }) => {
  const check = page.getByLabel('기록 있는 직원만')
  await check.check()
  await card(page, '연차 초과').click()
  await expect(check).not.toBeChecked()
  await check.check()
  await expect(card(page, '연차 초과')).toHaveAttribute('aria-pressed', 'false')
  await check.uncheck()
  await page.locator('.filters').getByLabel('부서').selectOption({ label: '생산' })
  const issues = sum([...await column(page, 3), ...await column(page, 4), ...await column(page, 5)])
  await expect(card(page, '지각·조퇴·결근').locator('.stat-value')).toHaveText(`${issues}건`)
})
