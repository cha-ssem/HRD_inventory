// 직원 관리: 한 화면 배치, 버튼으로 펼치는 등록 양식, 좌우로 나눈 목록
import { expect, test } from '@playwright/test'
import { loadSample } from './helpers.js'

const height = (page) => page.evaluate(() => document.documentElement.scrollHeight)
const rows = (page) => page.locator('main tbody tr')
const form = (page) => page.getByRole('form', { name: '직원 등록' })

test.beforeEach(async ({ page }) => {
  await loadSample(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/#/employees')
  await expect(rows(page)).toHaveCount(28)
})

test('직원 28명이 PC(1280×800)에서 스크롤 없이 사번 순서대로 보인다', async ({ page }) => {
  expect(await height(page)).toBeLessThanOrEqual(800)
  await expect(page.locator('main table')).toHaveCount(2)
  const numbers = await page.locator('main tbody tr td:first-child').allInnerTexts()
  expect(new Set(numbers).size).toBe(28)
  expect(numbers).toEqual(numbers.toSorted())
  await expect(page.locator('main table').first().locator('thead th')).toHaveText(['사번', '이름', '부서', '직급', '직무', '입사일', '상태'])
})

test('글자를 칠 때마다 걸러지고, 인원수가 바뀌며, 적으면 한 줄로 보인다', async ({ page }) => {
  const search = page.getByLabel('검색')
  await search.pressSequentially('김')
  await expect(search).toBeFocused()
  await expect(page.locator('main table')).toHaveCount(1)
  const count = await rows(page).count()
  expect(count).toBeLessThan(13)
  await expect(page.getByRole('status').filter({ hasText: '명' })).toHaveText(`${count}명`)
})

test('등록 버튼을 누르면 양식이 펼쳐지고, 등록하면 접히며 목록에 나온다', async ({ page }) => {
  await expect(form(page)).toBeHidden()
  await expect(page.getByLabel('직원 CSV 파일')).toBeHidden()
  await page.getByRole('button', { name: 'CSV로 한꺼번에 등록' }).click()
  await expect(page.getByLabel('직원 CSV 파일')).toBeVisible()
  const toggle = page.getByRole('button', { name: '직원 등록' })
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await form(page).getByLabel('사번').fill('ZZ-1')
  await form(page).getByLabel('이름').fill('새직원')
  await form(page).getByLabel('부서').selectOption({ index: 1 })
  await form(page).getByLabel('직급').selectOption({ index: 1 })
  await form(page).getByLabel('입사일').fill('2026-12-01')
  await form(page).getByRole('button', { name: '등록' }).click()
  await expect(form(page)).toBeHidden()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('link', { name: '새직원' })).toBeVisible()
})

test('직원이 60명이어도 내리는 동안 두 표의 제목 줄이 메뉴 아래에 남는다', async ({ page }) => {
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('hr-web:v1'))
    const extra = Array.from({ length: 32 }, (_, i) => ({ ...data.employees[0], id: `extra-${i}`, empNo: `HR-2${String(i).padStart(3, '0')}`, name: `추가${i}` }))
    localStorage.setItem('hr-web:v1', JSON.stringify({ ...data, employees: [...data.employees, ...extra] }))
  })
  await page.reload()
  await expect(rows(page)).toHaveCount(60)
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  const gaps = () => page.evaluate(() => {
    const bar = document.querySelector('.topbar').getBoundingClientRect().bottom
    return [...document.querySelectorAll('main thead')].map((el) => Math.abs(el.querySelector('th').getBoundingClientRect().top - bar))
  })
  await expect.poll(async () => Math.max(...await gaps())).toBeLessThanOrEqual(1)
  expect(await gaps()).toHaveLength(2)
})
