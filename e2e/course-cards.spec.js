// 교육과정: 요약 카드, 교육 기간, 올해 이수
import { expect, test } from '@playwright/test'
import { loadSample } from './helpers.js'

const rows = (page) => page.locator('main tbody tr')
const row = (page, name) => page.locator('main tbody tr', { hasText: name })
const card = (page, name) => page.locator('.stats').getByRole('button', { name })
const form = (page, name) => page.getByRole('form', { name })
const isoAfter = (days) => { const d = new Date(); d.setDate(d.getDate() + days); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

test.beforeEach(async ({ page }) => {
  await loadSample(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/#/courses')
  await expect(rows(page)).toHaveCount(12)
})

test('카드 네 개의 높이가 다른 화면과 같고, 누르면 그 수만큼 나오며 다시 누르면 전체로 돌아온다', async ({ page }) => {
  expect(await page.locator('.stat').evaluateAll((els) => els.map((el) => el.offsetHeight))).toEqual([98, 98, 98, 98])
  for (const name of ['사용 중인 과정', '진행 중인 과정', '이수가 덜 끝난 의무교육', '역량이 연결되지 않은 과정']) {
    const count = Number.parseInt(await card(page, name).locator('.stat-value').innerText(), 10)
    expect(count).toBeGreaterThan(0)
    await card(page, name).click()
    await expect(card(page, name)).toHaveAttribute('aria-pressed', 'true')
    await expect(card(page, name)).toBeFocused()
    await expect(rows(page)).toHaveCount(count)
    await expect(page.locator('.title-count')).toHaveText(`과정 목록${count}개`)
  }
  await card(page, '역량이 연결되지 않은 과정').click()
  await expect(rows(page)).toHaveCount(12)
})

test('교육 기간을 넣으면 진행 중으로 세고, 종료일이 앞서면 저장하지 않는다', async ({ page }) => {
  await expect(card(page, '진행 중인 과정').locator('.stat-value')).toHaveText('2개')
  await row(page, '신임 관리자 과정').getByRole('button', { name: '수정' }).click()
  const edit = form(page, '교육과정 수정')
  await edit.getByLabel('교육 시작일').fill(isoAfter(0))
  await edit.getByLabel('교육 종료일').fill(isoAfter(-1))
  await edit.getByRole('button', { name: '저장' }).click()
  await expect(page.locator('.toast', { hasText: '종료일' })).toBeVisible()
  await edit.getByLabel('교육 종료일').fill(isoAfter(1))
  await edit.getByRole('button', { name: '저장' }).click()
  await expect(row(page, '신임 관리자 과정')).toContainText('진행 중')
  await expect(card(page, '진행 중인 과정').locator('.stat-value')).toHaveText('3개')
})

test('역량이 없는 과정을 눌러 연결하면 카드에서 빠진다', async ({ page }) => {
  await card(page, '역량이 연결되지 않은 과정').click()
  await expect(row(page, '구매 협상 실무')).toBeVisible()
  await row(page, '구매 협상 실무').getByRole('button', { name: '수정' }).click()
  await form(page, '교육과정 수정').getByRole('checkbox', { name: '협업' }).check()
  await form(page, '교육과정 수정').getByRole('button', { name: '저장' }).click()
  await expect(card(page, '역량이 연결되지 않은 과정').locator('.stat-value')).toHaveText('0개')
})

test('카드를 눌러도 등록하던 내용이 남고, 등록하면 새 과정이 보이게 전체로 돌아간다', async ({ page }) => {
  await page.getByRole('button', { name: '과정 등록' }).click()
  const add = form(page, '교육과정 등록')
  await add.getByLabel('과정명').fill('적던 과정')
  await card(page, '진행 중인 과정').click()
  await expect(rows(page)).toHaveCount(2)
  await expect(add.getByLabel('과정명')).toHaveValue('적던 과정')
  await add.getByLabel('교육 시간').fill('2')
  await add.getByRole('button', { name: '등록' }).click()
  await expect(row(page, '적던 과정')).toBeVisible()
  await expect(rows(page)).toHaveCount(13)
})
