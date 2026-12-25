// 사용성 3순위: 제목 줄 고정, 체크 칸 줄 맞춤, 위험한 버튼 떨어뜨리기, 글자 대비
import { expect, test } from '@playwright/test'
import { loadSample } from './helpers.js'

const SCREENS = ['/', '/employees', '/departments', '/attendance', '/attendance?tab=leave', '/attendance?tab=monthly', '/attendance?tab=balance', '/courses', '/training', '/training?tab=mandatory', '/reviews', '/reviews?tab=results', '/reviews?tab=needs', '/reviews?tab=compare', '/reviews?tab=setup', '/reports', '/reports?tab=monthly', '/reports?tab=tenure', '/settings', '/settings?tab=org', '/settings?tab=leave']

test('PC에서 긴 표를 내려도 제목 줄이 메뉴 바로 아래에 보인다', async ({ page }) => {
  await loadSample(page)
  // 직원 목록이 한 줄로 길어지는 너비
  await page.setViewportSize({ width: 1000, height: 720 })
  for (const path of ['/employees', '/training', '/reports']) {
    await page.goto(`/#${path}`)
    if (path === '/training') await page.getByRole('button', { name: /더 보기/ }).click()
    await page.locator('.table-wrap tbody tr').nth(20).evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 300))
    const head = page.locator('.table-wrap thead th').first()
    const gap = async () => (await head.boundingBox()).y - (await page.locator('.topbar').evaluate((el) => el.getBoundingClientRect().bottom))
    await expect.poll(async () => Math.abs(await gap()), { message: path }).toBeLessThanOrEqual(1)
    const onTop = await head.evaluate((el) => { const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) })
    expect(onTop).toBe(true)
  }
})

test('PC 폭에서도 어느 화면이든 옆으로 넘치지 않는다', async ({ page }) => {
  await loadSample(page)
  for (const width of [900, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    for (const path of SCREENS) {
      await page.goto(`/#${path}`)
      expect({ path, width, over: await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth) }).toEqual({ path, width, over: 0 })
    }
  }
})

test('수강 직원 체크 칸이 세로로 줄이 맞는다', async ({ page }) => {
  await loadSample(page)
  await page.goto('/#/training')
  const lefts = await page.locator('.checks.people .check').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().left)))
  const perRow = lefts.lastIndexOf(lefts[0]) === 0 ? 1 : lefts.indexOf(lefts[0], 1)
  expect(perRow).toBeGreaterThan(3)
  lefts.forEach((left, i) => expect(left).toBe(lefts[i % perRow]))
})

test('되돌리기 어려운 버튼은 자주 쓰는 버튼과 떨어져 있다', async ({ page }) => {
  await loadSample(page)
  const distance = async (a, b) => (await b.boundingBox()).y - ((await a.boundingBox()).y + (await a.boundingBox()).height)
  const settings = page.locator('main')
  expect(await distance(settings.getByRole('button', { name: '백업 내려받기' }), settings.getByRole('button', { name: '전체 초기화' }))).toBeGreaterThan(40)
  await page.goto('/#/employees')
  await page.locator('main tbody a').first().click()
  await page.getByRole('button', { name: '정보 수정' }).click()
  const save = page.getByRole('form', { name: '직원 정보 수정' }).getByRole('button', { name: '저장' })
  expect(await distance(save, page.getByRole('button', { name: '퇴사 처리' }))).toBeGreaterThan(40)
})

test('모든 화면의 글자가 바탕과 4.5 이상 대비된다', async ({ page }) => {
  await loadSample(page)
  await page.locator('.toast').waitFor({ state: 'detached' })
  for (const path of SCREENS) {
    await page.goto(`/#${path}`)
    const low = await page.evaluate(() => {
      const rgb = (text) => (text.match(/[\d.]+/g) ?? []).map(Number)
      const lum = (c) => c.slice(0, 3).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
      const solid = (el) => { const c = rgb(getComputedStyle(el).backgroundColor); return c.length === 3 || c[3] === 1 ? c : el.parentElement ? solid(el.parentElement) : [255, 255, 255] }
      return [...document.querySelectorAll('main *')]
        .filter((el) => el.getClientRects().length && !el.disabled && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))
        .map((el) => { const [a, b] = [lum(rgb(getComputedStyle(el).color)), lum(solid(el))]; return { text: el.textContent.slice(0, 12), ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) } })
        .filter(({ ratio }) => ratio < 4.5)
    })
    expect({ path, low }).toEqual({ path, low: [] })
  }
})
