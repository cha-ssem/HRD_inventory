// 회사 로고: 설정에서 넣고, 증명서와 보고서에 나온다
import { expect, test } from '@playwright/test'
import { loadSample } from './helpers.js'

const picture = (page, width, height, noisy) => page.evaluate(([w, h, noise]) => {
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h })
  const pen = canvas.getContext('2d')
  const image = pen.createImageData(w, h)
  image.data.forEach((_, i) => { image.data[i] = i % 4 === 3 ? 255 : noise ? Math.random() * 255 : 90 })
  pen.putImageData(image, 0, 0)
  return canvas.toDataURL('image/png').split(',')[1]
}, [width, height, noisy])
const upload = async (page, size, name = 'logo.png', mimeType = 'image/png') => {
  const buffer = Buffer.from(await picture(page, ...size), 'base64')
  await page.getByLabel('로고 그림 고르기').setInputFiles({ name, mimeType, buffer })
}
const logo = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('hr-web:v1')).settings.logo)

test('로고를 넣으면 증명서와 보고서에 나오고, 지우면 원래대로 돌아간다', async ({ page }) => {
  await loadSample(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/#/settings?tab=org')
  await upload(page, [1600, 400, false])
  await expect(page.getByRole('img', { name: '회사 로고' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(800)
  const src = await logo(page)
  const id = await page.evaluate(() => JSON.parse(localStorage.getItem('hr-web:v1')).employees[1].id)
  await page.goto(`/#/issue?id=${id}`)
  await expect(page.locator('.issue-doc img')).toHaveAttribute('src', src)
  for (const tab of ['ledger', 'monthly', 'tenure']) {
    await page.goto(`/#/reports?tab=${tab}`)
    await expect(page.locator('.doc-title img')).toHaveAttribute('src', src)
  }
  await page.goto('/#/settings?tab=org')
  await page.getByRole('button', { name: '로고 지우기' }).click()
  await expect(page.getByRole('img', { name: '회사 로고' })).toHaveCount(0)
  await page.goto(`/#/issue?id=${id}`)
  await expect(page.locator('.issue-doc')).toBeVisible()
  await expect(page.locator('.issue-doc img')).toHaveCount(0)
  await page.goto('/#/reports')
  await expect(page.locator('.doc-title img')).not.toHaveAttribute('src', src)
})

test('큰 그림은 줄여서 저장하고, 그림이 아닌 파일은 안내한다', async ({ page }) => {
  await loadSample(page)
  await page.goto('/#/settings?tab=org')
  await upload(page, [1600, 800, true])
  await expect(page.getByRole('img', { name: '회사 로고' })).toBeVisible()
  const before = await logo(page)
  expect(before.length).toBeLessThanOrEqual(36_000)
  await page.getByLabel('로고 그림 고르기').setInputFiles({ name: 'a.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') })
  await expect(page.getByText(/PNG 또는 JPG/).last()).toBeVisible()
  await page.getByLabel('로고 그림 고르기').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('x') })
  await expect(page.getByText(/그림을 읽을 수 없습니다/)).toBeVisible()
  expect(await logo(page)).toBe(before)
})
