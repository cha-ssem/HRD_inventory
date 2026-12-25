// 직원 관리: 필터 칸과 퇴사일 칸
import { expect, test } from '@playwright/test'
import { loadSample } from './helpers.js'

const rows = (page) => page.locator('main tbody tr')
const bar = (page) => page.getByRole('group', { name: '직원 필터' })
const pick = (page, label, value) => bar(page).getByLabel(label).selectOption(value)
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('hr-web:v1')))
const heads = (page) => page.locator('main thead th')

test.beforeEach(async ({ page }) => {
  await loadSample(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/#/employees')
  await expect(rows(page)).toHaveCount(28)
})

test('퇴사자가 목록에 있을 때만 퇴사일 칸이 나오고, 저장된 날짜와 같다', async ({ page }) => {
  await expect(heads(page)).toHaveText(['사번', '이름', '부서', '직급', '직무', '고용 형태', '입사일', '상태'])
  await pick(page, '상태', '퇴사')
  await expect(heads(page)).toHaveText(['사번', '이름', '부서', '직급', '직무', '고용 형태', '입사일', '퇴사일', '상태'])
  const left = (await saved(page)).employees.filter((e) => e.leaveDate)
  await expect(rows(page)).toHaveCount(left.length)
  for (const e of left) await expect(rows(page).filter({ hasText: e.empNo }).locator('td').nth(7)).toHaveText(e.leaveDate)
  await pick(page, '상태', '')
  await expect(rows(page)).toHaveCount(30)
  await expect(heads(page)).toHaveCount(9)
})

test('여러 조건을 함께 고르면 모두 맞는 직원만 나오고, 조건 지우기로 돌아온다', async ({ page }) => {
  const clearButton = page.getByRole('button', { name: '조건 지우기' })
  await expect(clearButton).toBeHidden()
  const { employees } = await saved(page)
  const target = employees.find((e) => e.status === '재직')
  const year = target.hireDate.slice(0, 4)
  await pick(page, '직급', target.rank)
  await pick(page, '고용 형태', target.employmentType)
  await pick(page, '입사 연도', year)
  const want = employees.filter((e) => e.status !== '퇴사' && e.rank === target.rank && e.employmentType === target.employmentType && e.hireDate.startsWith(year))
  await expect(rows(page)).toHaveCount(want.length)
  await expect(page.getByRole('status').filter({ hasText: '명' })).toHaveText(`${want.length}명`)
  await clearButton.click()
  await expect(rows(page)).toHaveCount(28)
  await expect(bar(page).getByLabel('직급')).toHaveValue('')
  await expect(clearButton).toBeHidden()
})

test('퇴사 연도는 퇴사자를 볼 때만 나오고, 재직으로 바꾸면 조건도 풀린다', async ({ page }) => {
  const leaveYear = bar(page).getByLabel('퇴사 연도')
  await expect(leaveYear).toBeHidden()
  await pick(page, '상태', '퇴사')
  await expect(leaveYear).toBeVisible()
  const year = (await saved(page)).employees.find((e) => e.leaveDate).leaveDate.slice(0, 4)
  await leaveYear.selectOption(year)
  await expect(rows(page).first()).toContainText(`${year}-`)
  await pick(page, '상태', '재직')
  await expect(leaveYear).toBeHidden()
  await expect(rows(page)).toHaveCount((await saved(page)).employees.filter((e) => e.status === '재직').length)
})

test('부서 현황에서 온 뒤 조건을 지우면, 다시 그려져도 부서가 되살아나지 않는다', async ({ page }) => {
  await pick(page, '직급', '사원')
  const dept = (await saved(page)).departments[0]
  await page.goto(`/#/employees?dept=${dept.id}`)
  await expect(bar(page).getByLabel('부서')).toHaveValue(dept.id)
  await expect(bar(page).getByLabel('직급')).toHaveValue('')
  await page.getByRole('button', { name: '조건 지우기' }).click()
  await expect(rows(page)).toHaveCount(28)
  await page.getByRole('link', { name: '인사관리 대시보드' }).click()
  await page.goBack()
  await expect(rows(page)).toHaveCount(28)
})

test('필터 칸이 PC에서는 한 줄이고, 휴대폰에서는 화면 밖으로 넘치지 않는다', async ({ page }) => {
  await pick(page, '상태', '')
  const tops = await bar(page).locator('label:visible').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)))
  expect(tops).toHaveLength(8)
  expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(2)
  await page.setViewportSize({ width: 375, height: 800 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
})

test('퇴사 처리한 직원은 안내대로 상태를 「퇴사」로 고르면 퇴사일과 함께 맨 위에 볼 수 있다', async ({ page }) => {
  const person = (await saved(page)).employees.find((e) => e.status === '재직')
  await page.getByRole('link', { name: person.name }).click()
  await page.getByRole('button', { name: '정보 수정' }).click()
  const form = page.getByRole('form', { name: '퇴사 처리' })
  const date = await form.getByLabel('퇴사일').inputValue()
  await form.getByRole('button', { name: '퇴사 처리' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '퇴사 처리' }).click()
  await expect(page.locator('.toast').filter({ hasText: '직원 관리에서 상태를 「퇴사」로 고르면 볼 수 있습니다' })).toBeVisible()
  await page.getByRole('link', { name: '목록으로' }).click()
  await expect(rows(page)).toHaveCount(27)
  await pick(page, '상태', '퇴사')
  await expect(rows(page)).toHaveCount(3)
  await expect(rows(page).first()).toContainText(person.empNo)
  await expect(rows(page).first().locator('td').nth(7)).toHaveText(date)
})
