// 만족도조사 메일 보내기. 가짜 메일로 돌리며 실제로 보내지 않는다
import { expect, test } from '@playwright/test'
import { loadSample } from './helpers.js'
import { connectSheet, createFakeSheet } from './sheetHelpers.js'

const data = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('hr-web:v1')))
const setup = async (context, page) => {
  const sheet = createFakeSheet()
  await sheet.attach(context)
  await page.setViewportSize({ width: 1280, height: 800 })
  await loadSample(page)
  await connectSheet(page)
  // 들은 사람이 가장 많은 과정으로 만든다
  const { enrollments } = await data(page)
  const counts = enrollments.reduce((acc, r) => ({ ...acc, [r.courseId]: (acc[r.courseId] ?? 0) + 1 }), {})
  const [courseId] = Object.entries(counts).toSorted((a, b) => b[1] - a[1])[0]
  await page.goto('/#/survey')
  await page.getByLabel('교육과정', { exact: true }).selectOption(courseId)
  await page.getByRole('button', { name: '구글 폼 만들기' }).click()
  await expect(page.getByText('구글 폼을 만들었습니다')).toBeVisible()
  await page.getByRole('button', { name: '메일 보내기' }).click()
  return sheet
}
const panel = (page) => page.getByRole('region', { name: '메일 보내기' })
const confirm = (page) => page.getByRole('dialog').getByRole('button', { name: '메일 보내기' }).click()

test('받을 사람을 골라 회사메일과 개인메일로 보내고, 보낸 사람은 다음에 체크하지 않는다', async ({ context, page }) => {
  const sheet = await setup(context, page)
  const box = panel(page)
  await expect(box).toContainText('오늘 더 보낼 수 있는 메일: 100통')
  const checked = box.locator('input[name=mailTarget]:checked')
  expect(await checked.count()).toBeGreaterThan(10)
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(800)
  if (process.env.OUT) await page.screenshot({ path: `${process.env.OUT}mail.png` })
  await box.getByRole('button', { name: '모두 풀기' }).click()
  await box.getByRole('button', { name: '0명에게 메일 보내기' }).click()
  await expect(page.getByText('받을 사람을 한 명 이상 체크해 주세요.')).toBeVisible()
  // 개인메일이 있는 사람 한 명은 개인메일로, 없는 사람 한 명은 회사메일로
  const withPersonal = box.locator('li', { has: page.locator('select') }).first()
  const without = box.locator('li', { hasNot: page.locator('select') }).first()
  await withPersonal.getByRole('combobox').selectOption('personal')
  await withPersonal.getByRole('checkbox').check()
  await without.getByRole('checkbox').check()
  await box.getByRole('button', { name: '2명에게 메일 보내기' }).click()
  await expect(page.getByRole('dialog')).toContainText('1명은 개인메일로')
  expect(sheet.gs.mails).toHaveLength(0)
  await confirm(page)
  await expect(page.getByText('메일 2통을 보냈습니다.')).toBeVisible()
  expect(sheet.gs.mails.map((m) => m.to.split('@')[1]).toSorted()).toEqual(['example.com', 'example.net'])
  const { surveys: [survey] } = await data(page)
  expect(sheet.gs.mails[0].body).toContain(survey.url)
  expect(survey.sentTo).toHaveLength(2)
  await expect(box.getByText(/보냄$/)).toHaveCount(2)
  await expect(checked).toHaveCount(0)
  await expect(box).toContainText('98통')
  // 다시 체크하면 한 번 더 간다고 알린다
  await without.getByRole('checkbox').check()
  await box.getByRole('button', { name: '1명에게 메일 보내기' }).click()
  await expect(page.getByRole('dialog')).toContainText('이미 메일을 받은 1명')
  await page.getByRole('dialog').getByRole('button', { name: '취소' }).click()
  expect(sheet.gs.mails).toHaveLength(2)
  await page.setViewportSize({ width: 390, height: 800 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test('응답이 끊겨 다시 보내도 같은 사람에게 두 번 가지 않는다', async ({ context, page }) => {
  const sheet = await setup(context, page)
  const lost = { done: false }
  await context.route('https://script.google.com/**', async (route) => {
    const body = JSON.parse(route.request().postData() ?? '{}')
    if (body.action !== 'sendSurveyMail' || lost.done) return route.fallback()
    lost.done = true
    sheet.gs.post(body)
    return route.abort()
  })
  const submit = panel(page).getByRole('button', { name: /명에게 메일 보내기/ })
  await expect(submit).toBeEnabled()
  const people = Number.parseInt(await submit.innerText(), 10)
  await submit.click()
  await confirm(page)
  await expect(page.getByText(/구글 시트에 연결할 수 없습니다/).first()).toBeVisible()
  await submit.click()
  await confirm(page)
  await expect(page.getByText(`메일 ${people}통을 보냈습니다.`)).toBeVisible()
  expect(sheet.gs.mails).toHaveLength(people)
  expect(new Set(sheet.gs.mails.map((m) => m.to)).size).toBe(people)
})

test('권한을 승인하지 않았으면 할 일을 알리고 보내기를 막는다', async ({ context, page }) => {
  const sheet = await setup(context, page)
  await panel(page).getByRole('button', { name: '닫기' }).click()
  sheet.gs.mail.denied = true
  await page.getByRole('button', { name: '메일 보내기' }).click()
  await expect(panel(page)).toContainText('checkMailSetup')
  await expect(panel(page).getByRole('button', { name: /명에게 메일 보내기/ })).toBeDisabled()
})
