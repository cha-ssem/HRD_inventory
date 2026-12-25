// 직원 상세: 한 화면 배치, 접힌 수정 양식, 모두 보기
import { expect, test } from '@playwright/test'
import { loadSample } from './helpers.js'

const form = (page) => page.getByRole('form', { name: '직원 정보 수정' })
const panel = (page, title) => page.locator('section.panel', { has: page.getByRole('heading', { name: title }) })
const people = (page) => page.evaluate(() => {
  const data = JSON.parse(localStorage.getItem('hr-web:v1'))
  return data.employees.map(({ id, name, status }) => ({ id, name, status, trainings: data.enrollments.filter((r) => r.employeeId === id).length }))
})

test.beforeEach(async ({ page }) => {
  await loadSample(page)
  await page.setViewportSize({ width: 1280, height: 800 })
})

test('모든 직원의 상세가 PC(1280×800)에서 스크롤 없이 보인다', async ({ page }) => {
  const long = []
  for (const { id, name } of await people(page)) {
    await page.goto(`/#/employee?id=${id}`)
    await expect(page.getByRole('heading', { level: 1 })).toContainText(name)
    const height = await page.evaluate(() => document.documentElement.scrollHeight)
    if (height > 800) long.push([name, height])
  }
  expect(long).toEqual([])
})

test('정보 수정은 눌러야 펼쳐지고, 저장하면 접히며 제목에 바로 반영된다', async ({ page }) => {
  await page.goto(`/#/employee?id=${(await people(page))[0].id}`)
  await expect(form(page)).toBeHidden()
  await expect(page.getByRole('button', { name: '퇴사 처리' })).toBeHidden()
  const toggle = page.getByRole('button', { name: '정보 수정' })
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await form(page).getByLabel('직무').fill('시험 직무')
  await form(page).getByRole('button', { name: '저장' }).click()
  await expect(form(page)).toBeHidden()
  await expect(page.locator('.page-head')).toContainText('시험 직무')
})

test('다른 탭에서 바뀌어도 펼친 양식과 입력이 남는다', async ({ context, page }) => {
  await page.goto(`/#/employee?id=${(await people(page))[0].id}`)
  await page.getByRole('button', { name: '정보 수정' }).click()
  await form(page).getByLabel('직무').fill('적는 중')
  const other = await context.newPage()
  await other.goto('/#/settings?tab=org')
  await other.getByLabel('새 부서 이름').fill('새 부서')
  await other.getByRole('form', { name: '부서 추가' }).getByRole('button', { name: '추가' }).click()
  await expect(form(page).getByLabel('부서').locator('option', { hasText: '새 부서' })).toHaveCount(1)
  await expect(form(page).getByLabel('직무')).toHaveValue('적는 중')
  await expect(page.getByRole('button', { name: '정보 수정' })).toHaveAttribute('aria-expanded', 'true')
})

test('교육 기록은 최근 5건만 보이고 [모두 보기]로 전부 본다. 적던 내용은 그대로다', async ({ page }) => {
  const many = (await people(page)).toSorted((a, b) => b.trainings - a.trainings)[0]
  expect(many.trainings).toBeGreaterThan(5)
  await page.goto(`/#/employee?id=${many.id}`)
  const rows = panel(page, '교육 이력').locator('tbody tr')
  await expect(rows).toHaveCount(5)
  await page.getByRole('button', { name: '정보 수정' }).click()
  await form(page).getByLabel('직무').fill('적는 중')
  await panel(page, '교육 이력').getByRole('button', { name: /모두 보기/ }).click()
  await expect(rows).toHaveCount(many.trainings)
  await expect(form(page).getByLabel('직무')).toHaveValue('적는 중')
  await panel(page, '교육 이력').getByRole('button', { name: '접기' }).click()
  await expect(rows).toHaveCount(5)
})

test('역량 평가는 두 회차를 한 표에 나란히 보여 준다', async ({ page }) => {
  await page.goto(`/#/employee?id=${(await people(page))[0].id}`)
  const head = panel(page, '역량 평가').locator('thead th')
  await expect(head).toHaveCount(4)
  await expect(head.nth(1)).toContainText('2026 상반기')
  await expect(head.nth(2)).toContainText('2026 하반기')
})

test('휴대폰에서 역량 평가 표를 옆으로 밀지 않아도 변화까지 보인다', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto(`/#/employee?id=${(await people(page))[0].id}`)
  const wrap = panel(page, '역량 평가').locator('.table-wrap')
  await expect(wrap).toBeVisible()
  expect(await wrap.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
})
