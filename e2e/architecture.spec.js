// 설정 → 시스템 구성 → [시스템 아키텍처 보기]
import { expect, test } from '@playwright/test'

const open = async (page, size = { width: 1280, height: 800 }) => {
  await page.setViewportSize(size)
  await page.goto('/#/settings')
  await page.getByRole('button', { name: '시스템 아키텍처 보기' }).click()
  const dialog = page.getByRole('dialog', { name: '시스템 아키텍처' })
  await expect(dialog).toBeVisible()
  return dialog
}

// 화면 전체를 이어서 남긴다 (OUT을 줄 때만)
const capture = async (page, dialog, name) => {
  if (!process.env.OUT) return
  const body = dialog.locator('.arch-body')
  const { total, step } = await body.evaluate((el) => ({ total: el.scrollHeight, step: el.clientHeight }))
  for (let i = 0; i * step < total && i < 9; i += 1) {
    await body.evaluate((el, top) => { el.scrollTop = top }, i * step)
    await page.screenshot({ path: `${process.env.OUT}${name}${i}.png` })
  }
}

test('단추를 누르면 큰 창에 구성도, 원칙, 데이터 지도, 흐름, 코드 구조, 운영 안내가 나온다', async ({ page }) => {
  const dialog = await open(page)
  const box = await dialog.boundingBox()
  expect(box.width).toBeGreaterThan(1200)
  expect(box.height).toBeGreaterThan(740)
  await expect(dialog.getByRole('img', { name: /브라우저 앱이 브라우저 저장소에 먼저 저장/ })).toBeVisible()
  expect(await dialog.locator('h3').allTextContents()).toEqual(['설계의 세 가지 원칙', '데이터 지도: 무엇이 어디에 저장되나', '입력 한 건이 다른 PC에 닿기까지', '코드가 화면에 닿기까지', '코드 구조', '운영할 때 알아 둘 점'])
  // 메뉴 이름은 실제 메뉴와 같다
  const drawn = (await dialog.locator('svg text').allTextContents()).join(' · ')
  for (const menu of await page.locator('#nav a').allTextContents()) expect(drawn).toContain(menu)
  await capture(page, dialog, 'arch-pc')
})

test('닫기 단추, Esc, 창 바깥을 누르면 닫히고 설정 화면이 그대로 있다', async ({ page }) => {
  const dialog = await open(page)
  await dialog.getByRole('button', { name: '닫기' }).click()
  await expect(page.locator('dialog')).toHaveCount(0)
  const show = page.getByRole('button', { name: '시스템 아키텍처 보기' })
  await expect(show).toBeFocused()
  await show.click()
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog')).toHaveCount(0)
  await show.click()
  await page.mouse.click(3, 400)
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(page).toHaveURL(/#\/settings$/)
})

test('구성도 글자가 칸을 넘지 않고, 좁은 화면에서는 구성도만 옆으로 민다', async ({ page }) => {
  for (const width of [1280, 900, 390]) {
    const dialog = await open(page, { width, height: 800 })
    for (const spacing of ['', '0.05em']) {
      const result = await dialog.evaluate((el, value) => {
        el.querySelectorAll('*').forEach((x) => { x.style.letterSpacing = value })
        const body = el.querySelector('.arch-body')
        const map = el.querySelector('.arch-scroll')
        const out = [...el.querySelectorAll('.map-node, .map-frame, .map-list')].flatMap((g) => {
          const box = g.querySelector('rect').getBBox()
          return [...g.querySelectorAll('text')].filter((t) => { const b = t.getBBox(); return b.x < box.x + 3 || b.x + b.width > box.x + box.width - 3 || b.y < box.y || b.y + b.height > box.y + box.height }).map((t) => t.textContent)
        })
        return { page: body.scrollWidth > body.clientWidth, map: map.scrollWidth > map.clientWidth, out }
      }, spacing)
      expect({ width, spacing, ...result }).toEqual({ width, spacing, page: false, map: width < 1000, out: [] })
    }
    await page.keyboard.press('Escape')
  }
  await capture(page, await open(page, { width: 390, height: 800 }), 'arch-phone')
})
