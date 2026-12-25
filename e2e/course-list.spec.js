// 교육과정: 한 화면 배치, 버튼으로 펼치는 등록 양식, 목록 위에 나오는 수정 양식
import { expect, test } from '@playwright/test'
import { loadSample } from './helpers.js'

const row = (page, name) => page.locator('main tbody tr', { hasText: name })
const form = (page, name) => page.getByRole('form', { name })

const rowHeights = (page) => page.locator('main tbody tr').evaluateAll((els) => [...new Set(els.map((el) => Math.round(el.getBoundingClientRect().height)))])

test.beforeEach(async ({ page }) => {
  await loadSample(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/#/courses')
  await expect(page.locator('main tbody tr')).toHaveCount(12)
})

test('과정 12개가 PC(1280×800)에서 스크롤 없이 보이고, 과정 수가 나온다', async ({ page }) => {
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(800)
  await expect(page.locator('.title-count')).toHaveText('과정 목록12개')
  // 다른 화면의 표와 줄 높이가 같다
  expect(await rowHeights(page)).toEqual([33])
  await expect(page.locator('main thead th')).toHaveText(['과정명', '분류', '방식', '시간', '의무', '교육 기간', '올해 이수', '대상', '키우는 역량', ''])
})

test('[과정 등록]을 누르면 양식이 펼쳐지고, 등록하면 접히며 목록에 나온다', async ({ page }) => {
  const toggle = page.getByRole('button', { name: '과정 등록' })
  await expect(form(page, '교육과정 등록')).toBeHidden()
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await form(page, '교육과정 등록').getByLabel('과정명').fill('새로 만든 과정')
  await form(page, '교육과정 등록').getByLabel('교육 시간').fill('2')
  await form(page, '교육과정 등록').getByRole('button', { name: '등록' }).click()
  await expect(row(page, '새로 만든 과정')).toBeVisible()
  await expect(form(page, '교육과정 등록')).toBeHidden()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
})

test('[수정]을 누르면 과정 이름과 양식 전체가 한눈에 보이고, 등록하던 내용은 남는다', async ({ page }) => {
  await page.getByRole('button', { name: '과정 등록' }).click()
  await form(page, '교육과정 등록').getByLabel('과정명').fill('적던 과정')
  await row(page, '신임 관리자 과정').getByRole('button', { name: '수정' }).click()
  await expect(form(page, '교육과정 등록')).toBeHidden()
  await expect(page.getByRole('heading', { name: '「신임 관리자 과정」 수정' })).toBeInViewport({ ratio: 1 })
  await expect(form(page, '교육과정 수정')).toBeInViewport({ ratio: 1 })
  await form(page, '교육과정 수정').getByRole('button', { name: '취소' }).click()
  await expect(form(page, '교육과정 수정')).toHaveCount(0)
  await page.getByRole('button', { name: '과정 등록' }).click()
  await expect(form(page, '교육과정 등록').getByLabel('과정명')).toHaveValue('적던 과정')
})

test('사용을 중지한 과정만 이름 옆에 표시된다', async ({ page }) => {
  await expect(page.locator('main table')).not.toContainText('사용 중지')
  await row(page, '구매 협상 실무').getByRole('button', { name: '수정' }).click()
  await form(page, '교육과정 수정').getByRole('checkbox', { name: '사용 중' }).uncheck()
  await form(page, '교육과정 수정').getByRole('button', { name: '저장' }).click()
  await expect(row(page, '구매 협상 실무').locator('td').first()).toContainText('사용 중지')
  await expect(page.getByText('사용 중지', { exact: true })).toHaveCount(1)
  await expect(form(page, '교육과정 수정')).toHaveCount(0)
})

test('수정하는 동안 다른 창에서 과정이 바뀌어도 입력하던 내용이 남는다', async ({ context, page }) => {
  await row(page, '신임 관리자 과정').getByRole('button', { name: '수정' }).click()
  await form(page, '교육과정 수정').getByLabel('교육 시간').fill('20')
  const other = await context.newPage()
  await other.goto('/#/courses')
  await other.getByRole('button', { name: '과정 등록' }).click()
  await form(other, '교육과정 등록').getByLabel('과정명').fill('다른 창 과정')
  await form(other, '교육과정 등록').getByLabel('교육 시간').fill('1')
  await form(other, '교육과정 등록').getByRole('button', { name: '등록' }).click()
  await expect(row(page, '다른 창 과정')).toBeVisible()
  await expect(form(page, '교육과정 수정').getByLabel('교육 시간')).toHaveValue('20')
  await form(page, '교육과정 수정').getByRole('button', { name: '저장' }).click()
  await expect(form(page, '교육과정 수정')).toHaveCount(0)
  await expect(row(page, '신임 관리자 과정').locator('td').nth(3)).toHaveText('20')
})
