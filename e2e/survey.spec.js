// 교육 만족도조사: 구글 폼 만들기, 링크 복사, 결과, 마감, 취소. 가짜 구글 폼으로 돌린다
import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import jsQR from 'jsqr'
import { loadSample } from './helpers.js'
import { connectSheet, createFakeSheet } from './sheetHelpers.js'

const surveys = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('hr-web:v1')).surveys)
const makeForm = async (page) => {
  await page.goto('/#/survey')
  await page.getByLabel('교육과정', { exact: true }).selectOption({ index: 1 })
  await page.getByRole('button', { name: '구글 폼 만들기' }).click()
  await expect(page.getByText('구글 폼을 만들었습니다')).toBeVisible()
}
const setup = async (context, page) => {
  const sheet = createFakeSheet()
  await sheet.attach(context)
  await page.setViewportSize({ width: 1280, height: 800 })
  await loadSample(page)
  await connectSheet(page)
  return sheet
}

test('시트를 연결하지 않으면 만들 수 없고 연결하는 곳을 알려 준다', async ({ page }) => {
  await loadSample(page)
  await page.getByRole('navigation').getByRole('link', { name: '설문 설정' }).click()
  await expect(page.getByRole('button', { name: '구글 폼 만들기' })).toBeDisabled()
  await expect(page.getByRole('link', { name: '시트 연결하기' })).toBeVisible()
  await expect(page.getByText('만든 설문이 없습니다')).toBeVisible()
})

test('문항을 골라 구글 폼을 만들고, 링크를 복사하고, 5명부터 결과를 본다', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const sheet = await setup(context, page)
  await page.goto('/#/survey')
  await page.getByRole('button', { name: '구글 폼 만들기' }).click()
  await expect(page.getByText('교육과정을 선택해 주세요.')).toBeVisible()
  await page.getByRole('checkbox', { name: /강사의 설명/ }).uncheck()
  await page.getByLabel('추가할 문항', { exact: true }).fill('다음에도 추천한다')
  await page.getByLabel('추가할 문항', { exact: true }).press('Enter')
  await expect(page.getByRole('checkbox', { name: /다음에도 추천한다/ })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: /강사의 설명/ })).not.toBeChecked()
  await makeForm(page)
  const [form] = Object.values(sheet.gs.forms)
  expect(form.items.map((i) => i.title)).toEqual(['교육 내용이 만족스러웠다', '교육 시간과 일정이 알맞았다', '내 업무에 도움이 된다', '좋았던 점을 적어 주세요', '개선할 점을 적어 주세요', '다음에도 추천한다'])
  await page.locator('.survey-side tbody').getByRole('button', { name: '링크 복사' }).click()
  await expect(page.getByText('응답 링크를 복사했습니다')).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe((await surveys(page))[0].url)
  // 4명이면 숨긴다
  for (let i = 0; i < 4; i += 1) form.respond(['5', '4', '4', `실습이 좋았다 ${i}`, '', '5'])
  await page.getByRole('button', { name: '결과 가져오기' }).click()
  const result = page.getByRole('region', { name: '설문 결과' })
  await expect(result).toContainText('응답 4명')
  await expect(result).toContainText('5명보다 적으면')
  await expect(result).not.toContainText('실습이 좋았다')
  form.respond(['3', '4', '4', '', '시간이 짧았다', '5'])
  await page.getByRole('button', { name: '결과 가져오기' }).click()
  await expect(result).toContainText('응답 5명')
  await expect(result.getByRole('row', { name: /교육 내용이 만족스러웠다/ })).toContainText('4.6')
  await expect(result.getByText('시간이 짧았다')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(800)
  if (process.env.OUT) await page.screenshot({ path: `${process.env.OUT}survey.png` })
  // 의견은 이 PC에도 시트에도 저장하지 않는다
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('시간이 짧았다')
  expect(JSON.stringify(sheet.gs.sheets.surveys?.cells ?? [])).not.toContain('시간이 짧았다')
})

test('마감하고 다시 받고, 취소하면 폼을 닫고 기록은 남긴다', async ({ context, page }) => {
  const sheet = await setup(context, page)
  await makeForm(page)
  const [form] = Object.values(sheet.gs.forms)
  const row = page.locator('.survey-side tbody tr').first()
  await row.getByRole('button', { name: '마감' }).click()
  await expect(row.locator('.badge')).toHaveText('마감')
  expect(form.accepting).toBe(false)
  await row.getByRole('button', { name: '다시 받기' }).click()
  await expect(row.locator('.badge')).toHaveText('응답 받는 중')
  expect(form.accepting).toBe(true)
  await row.getByRole('button', { name: '취소' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '설문 취소' }).click()
  await expect(row.locator('.badge')).toHaveText('취소')
  expect(form.accepting).toBe(false)
  expect(await surveys(page)).toHaveLength(1)
  await expect.poll(() => JSON.parse(sheet.gs.sheets.surveys?.cells[1]?.[4] ?? '{}').cancelled, { timeout: 10_000 }).toBe(true)
})

test('Apps Script가 예전 버전이거나 응답이 끊기면 알리고, 다시 눌러도 폼은 하나만 생긴다', async ({ context, page }) => {
  const sheet = await setup(context, page)
  await page.goto('/#/survey')
  await page.getByLabel('교육과정', { exact: true }).selectOption({ index: 1 })
  // 서버는 폼을 만들었는데 답을 받지 못한 경우
  const lost = { done: false }
  await context.route('https://script.google.com/**', async (route) => {
    const body = JSON.parse(route.request().postData() ?? '{}')
    if (body.action !== 'createSurvey' || lost.done) return route.fallback()
    lost.done = true
    sheet.gs.post(body)
    return route.abort()
  })
  await page.getByRole('button', { name: '구글 폼 만들기' }).click()
  await expect(page.getByText(/구글 시트에 연결할 수 없습니다/).first()).toBeVisible()
  await page.getByRole('button', { name: '구글 폼 만들기' }).click()
  await expect(page.getByText('구글 폼을 만들었습니다')).toBeVisible()
  expect(Object.keys(sheet.gs.forms)).toHaveLength(1)
  expect(await surveys(page)).toHaveLength(1)
})

test('문항을 고치고, 기본 문항으로 저장하면 다음에도 나오며, 처음 문항으로 되돌릴 수 있다', async ({ context, page }) => {
  const sheet = await setup(context, page)
  await page.goto('/#/survey')
  await page.getByRole('button', { name: '「교육 내용이 만족스러웠다」 수정' }).click()
  const edit = page.getByLabel('문항 고치기')
  await expect(edit).toBeFocused()
  if (process.env.OUT) await page.screenshot({ path: `${process.env.OUT}edit.png` })
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(800)
  // Esc는 원래대로, 빈칸은 막는다
  await edit.fill('버릴 문구')
  await edit.press('Escape')
  await expect(page.getByRole('checkbox', { name: /교육 내용이 만족스러웠다/ })).toBeVisible()
  await page.getByRole('button', { name: '「교육 내용이 만족스러웠다」 수정' }).click()
  await edit.fill(' ')
  await edit.press('Enter')
  await expect(page.getByText('문항을 입력해 주세요.')).toBeVisible()
  await edit.fill('실습 내용이 만족스러웠다')
  await edit.press('Enter')
  await expect(edit).toHaveCount(0)
  // 종류도 바꾸고, [확인]을 누르지 않고 저장해도 반영된다
  await page.getByRole('button', { name: '「강사의 설명을 이해하기 쉬웠다」 수정' }).click()
  await page.getByLabel('고칠 문항 종류').selectOption('text')
  await page.getByRole('checkbox', { name: /교육 시간과 일정이/ }).uncheck()
  await page.getByRole('button', { name: '기본 문항으로 저장' }).click()
  await expect(page.getByText('체크한 문항 5개를 기본 문항으로 저장했습니다.')).toBeVisible()
  await page.reload()
  const boxes = page.locator('.survey-question')
  await expect(boxes).toHaveCount(5)
  await expect(boxes.nth(0)).toContainText('실습 내용이 만족스러웠다 · 5점')
  await expect(boxes.nth(1)).toContainText('강사의 설명을 이해하기 쉬웠다 · 의견')
  await makeForm(page)
  const [form] = Object.values(sheet.gs.forms)
  expect(form.items.map((i) => i.type)).toEqual(['SCALE', 'PARAGRAPH_TEXT', 'SCALE', 'PARAGRAPH_TEXT', 'PARAGRAPH_TEXT'])
  await page.getByRole('button', { name: '처음 문항으로' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '되돌리기' }).click()
  await expect(boxes).toHaveCount(6)
  await expect(boxes.nth(0)).toContainText('교육 내용이 만족스러웠다')
  // 이미 만든 설문은 그대로다
  expect((await surveys(page))[0].questions[0].text).toBe('실습 내용이 만족스러웠다')
})

// 화면에 보이는 그림이나 저장한 그림을 실제로 판독한다
const readQr = async (page, png) => {
  const { data, width, height } = await page.evaluate(async (base64) => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: 'image/png' }))
    const canvas = Object.assign(document.createElement('canvas'), { width: bitmap.width, height: bitmap.height })
    const pen = canvas.getContext('2d')
    pen.drawImage(bitmap, 0, 0)
    return { data: [...pen.getImageData(0, 0, bitmap.width, bitmap.height).data], width: bitmap.width, height: bitmap.height }
  }, png.toString('base64'))
  return jsQR(new Uint8ClampedArray(data), width, height)?.data
}

test('폼을 만들면 응답 주소와 QR 코드가 나오고, QR을 읽으면 응답 주소다', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await setup(context, page)
  await makeForm(page)
  const [{ url }] = await surveys(page)
  const share = page.getByRole('region', { name: '응답 링크' })
  await expect(share.getByLabel('응답 주소')).toHaveValue(url)
  await share.getByRole('button', { name: '링크 복사' }).click()
  await expect(page.getByText('응답 링크를 복사했습니다')).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url)
  expect(await readQr(page, await share.getByRole('img').screenshot())).toBe(url)
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(800)
  if (process.env.OUT) await page.screenshot({ path: `${process.env.OUT}share.png` })
  // 목록의 버튼은 한 줄이고 표가 옆으로 넘치지 않는다
  const list = await page.locator('.survey-side .table-wrap').evaluate((el) => ({
    fits: el.scrollWidth <= el.clientWidth, rows: new Set([...el.querySelectorAll('td .btn')].map((b) => Math.round(b.getBoundingClientRect().top))).size,
    oneLine: [...el.querySelectorAll('td .btn')].every((b) => b.getBoundingClientRect().height < 40),
  }))
  expect(list).toEqual({ fits: true, rows: 1, oneLine: true })

  const download = page.waitForEvent('download')
  await share.getByRole('button', { name: 'QR 그림 저장' }).click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/QR\.png$/)
  expect(await readQr(page, await readFile(await file.path()))).toBe(url)

  await share.getByRole('button', { name: 'QR 크게 보기' }).click()
  const dialog = page.getByRole('dialog', { name: 'QR 코드 크게 보기' })
  expect(await readQr(page, await dialog.getByRole('img').screenshot())).toBe(url)
  expect(await dialog.evaluate((el) => el.scrollHeight <= el.clientHeight && el.getBoundingClientRect().bottom <= 800)).toBe(true)
  if (process.env.OUT) await page.screenshot({ path: `${process.env.OUT}qr.png` })
  await dialog.getByRole('button', { name: '닫기' }).click()
  await expect(dialog).toHaveCount(0)

  // 닫은 뒤에도 목록에서 다시 열고, 결과를 보면 자리를 내준다
  await share.getByRole('button', { name: '닫기' }).click()
  await expect(share).toHaveCount(0)
  await page.getByRole('button', { name: 'QR 보기' }).click()
  await expect(share).toBeVisible()
  await page.setViewportSize({ width: 390, height: 800 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  if (process.env.OUT) await page.screenshot({ path: `${process.env.OUT}phone.png`, fullPage: true })
  await page.getByRole('button', { name: '결과 가져오기' }).click()
  await expect(page.getByRole('region', { name: '설문 결과' })).toBeVisible()
  await expect(share).toHaveCount(0)
})
