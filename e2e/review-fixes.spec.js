// 2-0 리뷰에서 고친 동작을 화면에서 확인한다
import { expect, test } from '@playwright/test'
import { loadSample, stat } from './helpers.js'

test('H1 저장 데이터가 깨져 있으면 덮어쓰지 않고 복구 화면을 보여 준다', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.setItem('hr-web:v1', '{broken'))
  await page.reload()
  await expect(page.getByRole('heading', { name: '저장된 데이터를 확인해 주세요' })).toBeVisible()
  await page.goto('/#/employees')
  await expect(page.getByRole('heading', { name: '저장된 데이터를 확인해 주세요' })).toBeVisible()
  expect(await page.evaluate(() => [localStorage.getItem('hr-web:v1'), localStorage.getItem('hr-web:v1:rescue')])).toEqual(['{broken', '{broken'])
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '원본 내려받기' }).click()])
  expect(download.suggestedFilename()).toMatch(/^인사관리_원본_/)
  await page.getByRole('button', { name: '빈 상태로 새로 시작' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '새로 시작' }).click()
  await expect(page.getByRole('heading', { name: '직원 관리' })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('hr-web:v1:rescue'))).toBe('{broken')
})

test('H2 두 탭에서 입력해도 서로의 입력을 지우지 않는다', async ({ context }) => {
  const a = await context.newPage()
  const b = await context.newPage()
  await a.goto('/#/settings?tab=org')
  await b.goto('/#/settings?tab=org')
  await b.getByLabel('새 부서 이름').fill('B탭 부서')
  await b.getByRole('form', { name: '부서 추가' }).getByRole('button', { name: '추가' }).click()
  await expect(a.getByText('다른 탭에서 바뀐 내용을 불러왔습니다.')).toBeVisible()
  await a.getByLabel('새 부서 이름').fill('A탭 부서')
  await a.getByRole('form', { name: '부서 추가' }).getByRole('button', { name: '추가' }).click()
  await b.reload()
  await expect(b.getByLabel('B탭 부서 새 이름')).toBeVisible()
  await expect(b.getByLabel('A탭 부서 새 이름')).toBeVisible()
})

test('M1 항목이 틀린 백업 파일은 어디가 틀렸는지 알려 주고 불러오지 않는다', async ({ page }) => {
  await loadSample(page)
  const bad = await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('hr-web:v1'))
    return JSON.stringify({ ...s, employees: [{ id: 'x' }] })
  })
  await page.getByLabel('백업 파일 불러오기').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from(bad) })
  await expect(page.getByText('백업 파일을 불러올 수 없습니다. 직원 1번째 항목: 사번(empNo)이 없거나 형식이 다릅니다.')).toBeVisible()
  await page.goto('/')
  await expect(stat(page, '재직 인원')).toHaveText('28명')
})

test('M3 1MB가 넘는 CSV는 받지 않고, 같은 파일을 다시 골라도 반응한다', async ({ page }) => {
  await loadSample(page)
  await page.goto('/#/employees')
  await page.getByRole('button', { name: 'CSV로 한꺼번에 등록' }).click()
  const big = Buffer.alloc(1024 * 1024 + 1, 'a')
  await page.getByLabel('직원 CSV 파일').setInputFiles({ name: 'big.csv', mimeType: 'text/csv', buffer: big })
  await expect(page.getByText('CSV 파일은 1MB까지 올릴 수 있습니다. 파일을 나눠 주세요.')).toBeVisible()
  const bad = { name: 'bad.csv', mimeType: 'text/csv', buffer: Buffer.from('잘못된,머리글\n1,2') }
  await page.getByRole('button', { name: 'CSV로 한꺼번에 등록' }).click()
  await page.getByLabel('직원 CSV 파일').setInputFiles(bad)
  await expect(page.getByText(/첫 줄은/)).toHaveCount(1)
  await page.getByLabel('직원 CSV 파일').setInputFiles(bad)
  await expect(page.getByText(/첫 줄은/)).toHaveCount(2)
})

test('M4 퇴사일 이후 기록이 있으면 확인창에 건수를 보여 주고 함께 취소한다', async ({ page }) => {
  await loadSample(page)
  await page.goto('/#/attendance?tab=leave')
  const leave = page.getByRole('form', { name: '휴가 입력' })
  await leave.getByLabel('직원').selectOption({ index: 1 })
  const name = (await leave.getByLabel('직원').locator('option:checked').innerText()).split(' (')[0]
  await leave.getByLabel('시작일', { exact: true }).fill('2027-01-05')
  await leave.getByRole('textbox', { name: /^종료일/ }).fill('2027-01-05')
  await leave.getByRole('button', { name: '기록' }).click()
  await expect(page.getByText('휴가 1일을 기록했습니다.')).toBeVisible()
  await page.goto('/#/employees')
  await page.getByRole('link', { name, exact: true }).click()
  await page.getByRole('button', { name: '정보 수정' }).click()
  await page.getByLabel('퇴사일').fill('2026-12-31')
  await page.getByRole('button', { name: '퇴사 처리' }).click()
  await expect(page.getByRole('dialog')).toContainText('퇴사일 이후 기록 1건(근태 0, 휴가 1, 교육 0)은 함께 「취소」로 바뀝니다.')
  await page.getByRole('dialog').getByRole('button', { name: '퇴사 처리' }).click()
  await expect(page.locator('tr', { hasText: '2027-01-05' })).toContainText('취소')
})
