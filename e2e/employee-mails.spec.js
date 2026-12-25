// 직원 관리 → 메일 한꺼번에 넣기, 엑셀의 일반 CSV 읽기
import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { loadSample } from './helpers.js'

const employees = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('hr-web:v1')).employees)
const upload = (page, label, buffer) => page.getByLabel(label).setInputFiles({ name: 'mails.csv', mimeType: 'text/csv', buffer })

test('명단을 내려받아 고쳐 올리면 미리보기를 거쳐 메일만 바뀐다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await loadSample(page)
  await page.goto('/#/employees')
  // 옆 양식에 입력하던 내용은 파일을 올려도 남는다
  await page.getByRole('button', { name: '직원 등록' }).click()
  await page.getByRole('form', { name: '직원 등록' }).getByLabel('이름').fill('입력중')
  await page.getByRole('button', { name: '메일 한꺼번에 넣기' }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: '명단 내려받기' }).click()
  const csv = await readFile(await (await download).path(), 'utf-8')
  expect(csv.trim().split('\r\n')).toHaveLength(29)
  const before = await employees(page)
  const edited = csv.replace('hr1001@example.com', 'changed@example.com').replace('hr1002@example.com', 'bad-address').replace('hr1004@example.com,', 'hr1004@example.com,new@example.net')
  await upload(page, '메일 CSV 파일', Buffer.from(edited))
  const preview = page.getByRole('region', { name: '메일 미리보기' })
  await expect(preview).toContainText('저장할 사람 2명 · 그대로인 사람 25명 · 넣을 수 없는 줄 1개')
  await expect(preview.getByRole('list', { name: '넣을 수 없는 줄' })).toContainText('3번째 줄: 회사메일 형식')
  await expect(preview.getByRole('row', { name: /HR-1001/ })).toContainText('hr1001@example.com → changed@example.com')
  // 표의 제목 줄이 첫 줄보다 위에 있다
  const [head, first] = await preview.locator('tr').evaluateAll((rows) => rows.map((r) => r.firstElementChild.getBoundingClientRect()).map(({ top, bottom }) => ({ top, bottom })))
  expect(head.bottom).toBeLessThanOrEqual(first.top + 1)
  expect(await employees(page)).toEqual(before)
  await expect(page.getByRole('form', { name: '직원 등록' }).getByLabel('이름')).toHaveValue('입력중')
  await page.getByRole('button', { name: '직원 등록' }).click()
  if (process.env.OUT) await page.screenshot({ path: `${process.env.OUT}bulk.png` })
  await page.setViewportSize({ width: 390, height: 800 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.setViewportSize({ width: 1280, height: 800 })
  await preview.getByRole('button', { name: '2명 저장' }).click()
  await expect(page.getByText('2명의 메일을 저장했습니다.')).toBeVisible()
  await expect(preview).toHaveCount(0)
  const strip = ({ companyEmail, personalEmail, updatedAt, ...rest }) => rest
  const after = await employees(page)
  expect(after.map(strip)).toEqual(before.map(strip))
  expect(after.filter((e, i) => e.companyEmail !== before[i].companyEmail).map((e) => e.companyEmail)).toEqual(['changed@example.com'])
  expect(after.find((e) => e.empNo === 'HR-1004').personalEmail).toBe('new@example.net')
})

test('엑셀의 일반 CSV(한국어 윈도우 글자)로 저장한 파일도 읽는다', async ({ page }) => {
  await loadSample(page)
  await page.goto('/#/employees')
  await page.getByRole('button', { name: '메일 한꺼번에 넣기' }).click()
  // 「사번,이름,회사메일,개인메일」 (CP949)
  const head = Buffer.from('bbe7b9f82cc0ccb8a72cc8b8bbe7b8dec0cf2cb0b3c0ceb8dec0cf0d0a', 'hex')
  await upload(page, '메일 CSV 파일', Buffer.concat([head, Buffer.from('X-1,abc,x@example.com,')]))
  await expect(page.getByRole('list', { name: '넣을 수 없는 줄' })).toContainText('사번 X-1인 직원이 없습니다.')
  await page.getByRole('region', { name: '메일 미리보기' }).getByRole('button', { name: '취소' }).click()
  await expect(page.getByRole('region', { name: '메일 미리보기' })).toHaveCount(0)
})
