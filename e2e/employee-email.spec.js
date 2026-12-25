// 직원의 회사메일(필수)·개인메일(선택)
import { expect, test } from '@playwright/test'
import { loadSample } from './helpers.js'

const data = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('hr-web:v1')))
const height = (page) => page.evaluate(() => document.documentElement.scrollHeight)

test('메일 칸이 생기기 전 직원을 필터로 찾아 회사메일을 넣는다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await loadSample(page)
  const { id, name } = await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('hr-web:v1'))
    const [{ companyEmail, personalEmail, ...first }, ...rest] = saved.employees
    localStorage.setItem('hr-web:v1', JSON.stringify({ ...saved, employees: [first, ...rest] }))
    return first
  })
  await page.reload()
  await page.goto('/#/employees')
  const filter = page.getByRole('group', { name: '직원 필터' }).getByLabel('회사메일')
  await filter.selectOption('none')
  await expect(page.locator('main tbody tr')).toHaveCount(1)
  if (process.env.OUT) await page.screenshot({ path: `${process.env.OUT}mailfilter.png` })
  await page.locator('main tbody').getByRole('link', { name }).click()
  await expect(page.locator('.page-head')).toContainText('회사메일 없음')
  await page.getByRole('button', { name: '정보 수정' }).click()
  const form = page.getByRole('form', { name: '직원 정보 수정' })
  // 비워 두거나 다른 직원과 같으면 저장되지 않는다
  await form.getByRole('button', { name: '저장' }).click()
  expect((await data(page)).employees[0].companyEmail).toBeUndefined()
  await form.getByLabel('회사메일').fill('hr1002@example.com')
  await form.getByRole('button', { name: '저장' }).click()
  await expect(page.getByText(/회사메일 hr1002@example.com은 .* 님이 쓰고 있습니다/)).toBeVisible()
  await form.getByLabel('회사메일').fill('first@example.com')
  await form.getByLabel('개인메일 (선택)').fill('first@example.net')
  if (process.env.OUT) await page.screenshot({ path: `${process.env.OUT}mailform.png` })
  await form.getByRole('button', { name: '저장' }).click()
  await expect(page.locator('.page-head')).toContainText('first@example.com')
  expect((await data(page)).employees.find((e) => e.id === id)).toMatchObject({ companyEmail: 'first@example.com', personalEmail: 'first@example.net' })
  expect(await height(page)).toBeLessThanOrEqual(800)
  // 메일 주소가 길어도 제목 줄은 한 줄이고, 버튼을 밀어내지 않는다
  await page.getByRole('button', { name: '정보 수정' }).click()
  const long = `${'long.address.'.repeat(5)}name@example.com`
  await form.getByLabel('회사메일').fill(long)
  await form.getByRole('button', { name: '저장' }).click()
  await expect(page.locator('.page-head p span')).toHaveAttribute('title', new RegExp(long))
  const head = await page.locator('.page-head').boundingBox()
  expect(head.height).toBeLessThan(60)
  if (process.env.OUT) await page.screenshot({ path: `${process.env.OUT}maillong.png` })
  await page.setViewportSize({ width: 390, height: 800 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.setViewportSize({ width: 1280, height: 800 })
  // 개인메일은 화면에 내보이지 않고, 목록에는 메일이 없다
  await expect(page.locator('main')).not.toContainText('first@example.net')
  await page.goto('/#/employees')
  await filter.selectOption('')
  await expect(page.locator('main')).not.toContainText('@example')
})
