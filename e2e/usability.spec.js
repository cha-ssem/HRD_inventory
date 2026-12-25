// 가독성·사용성 1순위: 지난 기록 찾기, 입력 내용 지키기, 휴대폰 표, 안내 문구
import { expect, test } from '@playwright/test'
import { loadSample } from './helpers.js'
import { connectSheet, createFakeSheet, syncBar } from './sheetHelpers.js'

const form = (page, name) => page.getByRole('form', { name })
const records = (page) => page.locator('.record-list')

test('교육 이력에서 최근 50건보다 오래된 기록을 더 보고, 찾아서 취소한다', async ({ page }) => {
  await loadSample(page)
  await page.goto('/#/training')
  const rows = records(page).locator('tbody tr')
  await expect(rows).toHaveCount(50)
  await records(page).getByRole('button', { name: /더 보기/ }).click()
  expect(await rows.count()).toBeGreaterThan(50)
  await records(page).getByLabel('직원').pressSequentially('김하늘')
  await expect(records(page).getByLabel('직원')).toBeFocused()
  await expect(rows).toHaveCount(5)
  await rows.last().getByRole('button', { name: '취소' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '기록 취소' }).click()
  await expect(records(page).getByLabel('직원')).toHaveValue('김하늘')
  await expect(rows.last()).toContainText('취소')
  await records(page).getByRole('button', { name: '조건 지우기' }).click()
  await expect(rows).toHaveCount(50)
})

test('근태와 휴가도 기간으로 찾고, 기간이 거꾸로면 알려 준다', async ({ page }) => {
  await loadSample(page)
  await page.goto('/#/attendance?tab=leave')
  await records(page).getByLabel('시작일').fill('2000-01-01')
  await records(page).getByLabel('종료일').fill('2000-01-02')
  await expect(records(page)).toContainText('조건에 맞는 기록이 없습니다.')
  await records(page).getByLabel('시작일').fill('2000-02-01')
  await expect(records(page)).toContainText('시작일이 종료일보다 늦습니다')
  await page.goto('/#/attendance')
  await expect(records(page).locator('tbody tr')).toHaveCount(30)
})

test('기록한 뒤 날짜와 과정은 남고 직원과 메모는 비워진다', async ({ page }) => {
  await loadSample(page)
  await page.goto('/#/attendance')
  const att = form(page, '근태 입력')
  await att.getByLabel('직원').selectOption({ index: 3 })
  await att.getByLabel('날짜').fill('2026-01-06')
  await att.getByLabel('메모').fill('버스 지연')
  await att.getByRole('button', { name: '기록' }).click()
  await expect(page.getByText('근태를 기록했습니다.')).toBeVisible()
  await expect(att.getByLabel('날짜')).toHaveValue('2026-01-06')
  await expect(att.getByLabel('메모')).toHaveValue('')
  await expect(att.getByLabel('직원')).toHaveValue('')

  await page.goto('/#/training')
  const tr = form(page, '수강 기록 입력')
  await tr.getByLabel('교육과정').selectOption({ index: 2 })
  const course = await tr.getByLabel('교육과정').inputValue()
  await tr.getByLabel('교육일').fill('2026-01-07')
  await tr.locator('input[name=employeeIds]').first().check()
  await tr.getByRole('button', { name: '기록' }).click()
  await expect(page.getByText('1명의 수강 기록을 남겼습니다.')).toBeVisible()
  await expect(tr.getByLabel('교육과정')).toHaveValue(course)
  await expect(tr.getByLabel('교육일')).toHaveValue('2026-01-07')
  await expect(tr.locator('input[name=employeeIds]:checked')).toHaveCount(0)
})

test('다른 PC의 변경을 받아도 입력 중인 내용과 커서가 그대로 남는다', async ({ browser }) => {
  const sheet = createFakeSheet()
  const pcs = [await browser.newContext(), await browser.newContext()]
  await Promise.all(pcs.map((pc) => sheet.attach(pc)))
  const [a, b] = await Promise.all(pcs.map((pc) => pc.newPage()))
  await loadSample(a)
  await connectSheet(a)
  await connectSheet(b)

  await b.goto('/#/training')
  const tr = form(b, '수강 기록 입력')
  await tr.getByLabel('직원 부서 거르기').selectOption({ index: 1 })
  await tr.locator('input[name=employeeIds]:visible').first().check()
  await tr.getByLabel('메모').fill('적는 중')
  const shown = await tr.locator('input[name=employeeIds]:visible').count()

  await a.goto('/#/settings')
  await a.getByLabel('새 부서 이름').fill('다른 PC 부서')
  await form(a, '부서 추가').getByRole('button', { name: '추가' }).click()
  await expect(syncBar(a)).toContainText('시트와 맞춤')
  await a.locator('main').getByRole('button', { name: '지금 맞추기' }).click()
  await expect(a.getByText(/시트와 맞췄습니다/).first()).toBeVisible()
  await tr.getByLabel('메모').focus()
  await b.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(tr.getByLabel('직원 부서 거르기').locator('option', { hasText: '다른 PC 부서' })).toHaveCount(1, { timeout: 15_000 })
  await expect(tr.getByLabel('메모')).toHaveValue('적는 중')
  await expect(tr.getByLabel('메모')).toBeFocused()
  await expect(tr.locator('input[name=employeeIds]:checked')).toHaveCount(1)
  await expect(tr.locator('input[name=employeeIds]:visible')).toHaveCount(shown)
  await Promise.all(pcs.map((pc) => pc.close()))
})

test('다른 탭에서 바뀌어도 입력이 남고, 고치던 칸이 바뀌었으면 알려 준다', async ({ context, page }) => {
  await loadSample(page)
  const other = await context.newPage()
  const id = await page.evaluate(() => JSON.parse(localStorage.getItem('hr-web:v1')).employees[0].id)
  await page.goto(`/#/employee?id=${id}`)
  await other.goto(`/#/employee?id=${id}`)
  const mine = form(page, '직원 정보 수정')
  await mine.getByLabel('직무').fill('내가 고치는 직무')
  await form(other, '직원 정보 수정').getByLabel('직무').fill('다른 탭 직무')
  await form(other, '직원 정보 수정').getByRole('button', { name: '저장' }).click()
  await expect(page.getByText(/고치던 칸의 저장된 값이 다른 곳에서 바뀌었습니다/)).toBeVisible()
  await expect(mine.getByLabel('직무')).toHaveValue('내가 고치는 직무')
})

test('한글을 조합하는 중에는 다시 그리기를 미루고, 끝나면 최신 내용을 보여 준다', async ({ context, page }) => {
  await loadSample(page)
  const other = await context.newPage()
  await page.goto('/#/employees')
  await page.getByText('직원 등록', { exact: true }).click()
  const name = form(page, '직원 등록').getByLabel('이름')
  await name.fill('기')
  await name.dispatchEvent('compositionstart', { bubbles: true })
  await name.evaluate((el) => { el.dataset.mark = 'same' })
  await other.goto('/#/settings')
  await other.getByLabel('새 부서 이름').fill('새로 생긴 부서')
  await form(other, '부서 추가').getByRole('button', { name: '추가' }).click()
  await expect(page.getByText('다른 탭에서 바뀐 내용을 불러왔습니다.')).toBeVisible()
  await expect(name).toHaveAttribute('data-mark', 'same')
  await name.dispatchEvent('compositionend', { bubbles: true })
  await expect(form(page, '직원 등록').getByLabel('부서').locator('option', { hasText: '새로 생긴 부서' })).toHaveCount(1)
  await expect(name).toBeVisible()
  await expect(name).toHaveValue('기')
})

test('점수를 적다가 다른 직원을 고르면 적던 점수가 넘어가지 않는다', async ({ page }) => {
  await loadSample(page)
  await page.goto('/#/reviews')
  const picker = page.locator('.filters').getByLabel('직원')
  await picker.selectOption({ index: 1 })
  await form(page, '역량 점수 입력').getByLabel(/의견/).first().fill('첫 직원 의견')
  await picker.selectOption({ index: 2 })
  await expect(form(page, '역량 점수 입력').getByLabel(/의견/).first()).not.toHaveValue('첫 직원 의견')
})

test('휴대폰에서 어느 화면도 옆으로 넘치지 않고 이름이 한 줄로 보인다', async ({ page }) => {
  await loadSample(page)
  await page.setViewportSize({ width: 375, height: 800 })
  const paths = ['/', '/employees', '/departments', '/attendance', '/attendance?tab=leave', '/attendance?tab=monthly', '/attendance?tab=balance', '/courses', '/training', '/training?tab=mandatory', '/reviews', '/reviews?tab=results', '/reviews?tab=needs', '/reviews?tab=setup', '/reports', '/reports?tab=monthly', '/reports?tab=tenure', '/settings']
  for (const path of paths) {
    await page.goto(`/#${path}`)
    const { over, broken } = await page.evaluate(() => ({
      over: document.documentElement.scrollWidth - window.innerWidth,
      broken: [...document.querySelectorAll('main td a')].filter((a) => a.textContent.length <= 4 && a.getClientRects().length > 1).length,
    }))
    expect({ path, over, broken }).toEqual({ path, over: 0, broken: 0 })
  }
})

test('저장 안내가 시트 연결 상태에 맞고, 화면에 개발 단계 이름이 없다', async ({ context, page }) => {
  const sheet = createFakeSheet()
  await sheet.attach(context)
  await loadSample(page)
  await expect(page.locator('main')).toContainText('이 PC의 브라우저에만 저장됩니다')
  await expect(page.locator('main')).not.toContainText('Step')
  await connectSheet(page)
  await expect(page.locator('main')).toContainText('이 PC와 연결한 구글 시트에 함께 저장됩니다')
  await page.goto('/#/attendance?tab=leave')
  await expect(page.locator('main')).not.toContainText('Step')
})
