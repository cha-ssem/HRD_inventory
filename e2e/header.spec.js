// 상단 메뉴: 첫 줄은 로고·연결 상태·설정, 둘째 줄은 메뉴 두 묶음
import { expect, test } from '@playwright/test'

const boxOf = (page, selector) => page.locator(selector).boundingBox()

// PC마다 한글 글꼴의 폭이 다르다(Windows·Linux가 더 넓음). 한 글자가 글자 크기만큼 넓은 경우까지 확인한다
const widenFont = (page) => page.evaluate(() => {
  const context = document.createElement('canvas').getContext('2d')
  context.font = `100px ${getComputedStyle(document.body).fontFamily}`
  const spacing = Math.max(0, 1 - context.measureText('가').width / 100)
  document.querySelectorAll('.topbar *').forEach((el) => { el.style.letterSpacing = `${spacing}em` })
})

const linkRows = (page, selector) => page.locator(selector).evaluateAll((links) => new Set(links.map((el) => Math.round(el.getBoundingClientRect().top))).size)

test('메뉴 순서와 묶음, 지금 화면 표시', async ({ page }) => {
  await page.goto('/#/departments')
  await expect(page.locator('.nav-group').nth(0).getByRole('link')).toHaveText(['인사관리 대시보드', '직원 관리', '부서 현황', '근태·휴가', '증명서 발급'])
  await expect(page.locator('.nav-group').nth(1).getByRole('link')).toHaveText(['교육과정 대시보드', '교육 이력', '설문 설정', '역량 평가', '보고서 작성'])
  await expect(page.locator('.topbar [aria-current=page]')).toHaveText('부서 현황')
  await page.locator('.topbar').getByRole('link', { name: '설정', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('설정')
  await expect(page.locator('.topbar [aria-current=page]')).toHaveCount(1)
  await expect(page.locator('.settings-link')).toHaveAttribute('aria-current', 'page')
})

test('노트북 화면(1280px)에서 두 줄에 들어간다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/#/')
  await expect(page.locator('.syncbar')).toContainText('이 PC에만 저장 중')
  await widenFont(page)
  expect(await linkRows(page, '.nav a')).toBe(1)
  expect((await boxOf(page, '.topbar')).height).toBeLessThan(115)
  const [brand, sync, nav] = await Promise.all([boxOf(page, '.brand'), boxOf(page, '.syncbar'), boxOf(page, '.nav')])
  expect(sync.x).toBeGreaterThan(brand.x + brand.width)
  expect(nav.y).toBeGreaterThanOrEqual(sync.y + sync.height)
})

test('휴대폰(375px)에서 묶음마다 한 줄이고 옆으로 넘치지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/#/')
  await expect(page.locator('.syncbar-short')).toBeVisible()
  await expect(page.locator('.syncbar-text')).toBeHidden()
  await expect(page.locator('.settings-text')).toBeHidden()
  await widenFont(page)
  expect(await linkRows(page, '.nav a')).toBe(2)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  expect((await boxOf(page, '.topbar')).height).toBeLessThan(165)
})

test('어느 폭에서도 메뉴가 화면 밖으로 나가지 않고, PC에서는 한 줄이다', async ({ page }) => {
  await page.goto('/#/')
  for (const width of [360, 375, 390, 412, 431, 861, 900, 960, 1024, 1099, 1100, 1200, 1279, 1280, 1440]) {
    await page.setViewportSize({ width, height: 800 })
    const { right, rows } = await page.evaluate(() => {
      const boxes = [...document.querySelectorAll('.nav a')].map((a) => a.getBoundingClientRect())
      return { right: Math.max(...boxes.map((b) => b.right)), rows: new Set(boxes.map((b) => Math.round(b.top))).size }
    })
    // 메뉴 글자의 양 끝이 아래 내용의 양 끝과 맞는다
    const edge = await page.evaluate(() => {
      const main = document.querySelector('main')
      const style = getComputedStyle(main)
      const box = main.getBoundingClientRect()
      const links = [...document.querySelectorAll('.nav a')]
      const pad = parseFloat(getComputedStyle(links[0]).paddingLeft)
      return {
        left: Math.round(links[0].getBoundingClientRect().left + pad - box.left - parseFloat(style.paddingLeft)),
        right: Math.round(links.at(-1).getBoundingClientRect().right - pad - box.right + parseFloat(style.paddingRight)),
      }
    })
    expect({ width, left: Math.abs(edge.left) <= 1, right: Math.abs(edge.right) <= 1 }).toEqual({ width, left: true, right: true })
    expect({ width, fits: right <= width, oneRow: width <= 860 || rows === 1 }).toEqual({ width, fits: true, oneRow: true })
    if (process.env.OUT && [390, 900, 1280].includes(width)) await page.screenshot({ path: `${process.env.OUT}nav${width}.png`, clip: { x: 0, y: 0, width, height: 190 } })
  }
})
