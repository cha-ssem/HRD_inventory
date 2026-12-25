// 교육 이력: 한 화면 배치, 이름만 쓰는 직원 고르기, 부서별 미이수자
import { expect, test } from '@playwright/test'
import { loadSample } from './helpers.js'

const height = (page) => page.evaluate(() => document.documentElement.scrollHeight)
const people = (page) => page.getByRole('group', { name: '교육 받은 직원' })

test.beforeEach(async ({ page }) => {
  await loadSample(page)
  await page.setViewportSize({ width: 1280, height: 800 })
})

test('수강 기록과 의무교육 점검이 PC(1280×800)에서 스크롤 없이 보인다', async ({ page }) => {
  await page.goto('/#/training')
  await expect(page.locator('.record-list tbody tr')).toHaveCount(10)
  expect(await height(page)).toBeLessThanOrEqual(800)
  // 직원 28명이 칸 안에서도 스크롤 없이 모두 보인다
  await expect(people(page).getByRole('checkbox')).toHaveCount(28)
  expect(await people(page).evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(0)
  await page.getByRole('tab', { name: '의무교육 점검' }).click()
  await expect(page.locator('.mandatory-cards .panel')).toHaveCount(4)
  expect(await height(page)).toBeLessThanOrEqual(800)
})

test('직원은 이름만 보이고, 이름이 같으면 사번이 붙는다', async ({ page }) => {
  await page.goto('/#/training')
  await expect(people(page)).not.toContainText('HR-')
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('hr-web:v1'))
    const employees = data.employees.map((e, i) => (i === 1 ? { ...e, name: data.employees[0].name } : e))
    localStorage.setItem('hr-web:v1', JSON.stringify({ ...data, employees }))
  })
  await page.reload()
  await expect(people(page).getByText(/HR-/)).toHaveCount(2)
})

test('의무교육 점검의 이수 인원과 미이수자 이름 수를 더하면 대상 인원이다', async ({ page }) => {
  await page.goto('/#/training?tab=mandatory')
  const cards = page.locator('.mandatory-cards .panel')
  await expect(cards).toHaveCount(4)
  const rows = await cards.evaluateAll((els) => els.map((el) => ({ text: el.querySelector('.course-count').textContent, names: el.querySelectorAll('.dept-people a').length })))
  rows.forEach(({ text, names }) => {
    const [, done, total] = text.match(/(\d+)\/(\d+)명 이수/).map(Number)
    expect(done + names).toBe(total)
  })
  await cards.first().locator('.dept-people a').first().click()
  await expect(page).toHaveURL(/#\/employee\?/)
})

test('모두 미이수인 해도 한 화면에 보인다', async ({ page }) => {
  await page.goto('/#/training?tab=mandatory')
  await page.getByLabel('연도').selectOption({ index: 0 })
  await expect(page.locator('.course-count').first()).toHaveText(/^0\//)
  expect(await height(page)).toBeLessThanOrEqual(800)
})

test('체크 칸 글자가 꺾이지 않고, 휴대폰에서 막대와 이수 인원이 한 줄에 있다', async ({ page }) => {
  await page.goto('/#/training')
  const label = page.locator('.check', { has: page.locator('input[name=completed]') })
  expect((await label.boundingBox()).height).toBeLessThan(35)
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/#/training?tab=mandatory')
  const meter = page.locator('.course-meter').first()
  const middle = async (part) => { const box = await meter.locator(part).boundingBox(); return box.y + box.height / 2 }
  expect(Math.abs(await middle('.course-track') - await middle('.course-count'))).toBeLessThan(4)
})
