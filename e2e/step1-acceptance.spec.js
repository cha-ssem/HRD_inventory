// 요구사항 정의서 10장 「완료 기준 (Step 1)」을 그대로 확인한다.
import { expect, test } from '@playwright/test'
import { stat } from './helpers.js'

const DEPTS = ['생산', '품질', '설비', '구매·자재', '경영지원']

const setupDepartments = async (page) => {
  await page.goto('/#/settings?tab=org')
  for (const name of DEPTS) {
    await page.getByLabel('새 부서 이름').fill(name)
    await page.getByRole('form', { name: '부서 추가' }).getByRole('button', { name: '추가' }).click()
  }
}

const csv30 = () => {
  const rows = Array.from({ length: 30 }, (_, i) =>
    `T-${100 + i},검사직원${i + 1},${DEPTS[i % 5]},사원,조립,2024-0${1 + (i % 9)}-02,정규직,t${100 + i}@example.com,`)
  return `\uFEFF사번,이름,부서,직급,직무,입사일,고용형태,회사메일,개인메일\r\n${rows.join('\r\n')}`
}

const importCsv = async (page) => {
  await page.goto('/#/employees')
  await page.getByRole('button', { name: 'CSV로 한꺼번에 등록' }).click()
  await page.getByLabel('직원 CSV 파일').setInputFiles({ name: 'employees.csv', mimeType: 'text/csv', buffer: Buffer.from(csv30()) })
  await expect(page.getByText('30명을 등록했습니다.')).toBeVisible()
}

test('① 직원 30명을 CSV로 등록하고 검색·필터가 동작한다', async ({ page }) => {
  await setupDepartments(page)
  await importCsv(page)
  await expect(page.getByText('30명', { exact: true })).toBeVisible()
  await page.getByLabel('검색').fill('검사직원12')
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await page.getByLabel('검색').fill('')
  await page.locator('.filters').getByLabel('부서').selectOption({ label: '품질' })
  await expect(page.getByText('6명', { exact: true })).toBeVisible()
})

test('② 집합 교육 1건을 10명에게 기록하면 각 직원 상세에 보인다', async ({ page }) => {
  await setupDepartments(page)
  await importCsv(page)
  await page.goto('/#/courses')
  await page.getByRole('button', { name: '과정 등록' }).click()
  const course = page.getByRole('form', { name: '교육과정 등록' })
  await course.getByLabel('과정명').fill('집합교육 확인')
  await course.getByLabel('교육 시간').fill('2')
  await course.getByRole('button', { name: '등록' }).click()
  await page.goto('/#/training')
  const form = page.getByRole('form', { name: '수강 기록 입력' })
  await form.getByLabel('교육과정').selectOption({ label: '집합교육 확인 (2시간)' })
  const boxes = form.getByRole('group', { name: '교육 받은 직원' }).getByRole('checkbox')
  for (let i = 0; i < 10; i += 1) await boxes.nth(i).check()
  await form.getByRole('button', { name: '기록' }).click()
  await expect(page.getByText('10명의 수강 기록을 남겼습니다.')).toBeVisible()
  for (const n of [1, 5, 10]) {
    await page.goto('/#/employees')
    await page.getByLabel('검색').fill(`검사직원${n}`)
    await page.getByRole('link', { name: `검사직원${n}`, exact: true }).click()
    await expect(page.locator('tr', { hasText: '집합교육 확인' })).toBeVisible()
  }
})

test('③ 의무교육 미이수 인원이 대시보드와 교육 이력 화면에서 같다', async ({ page }) => {
  await page.goto('/#/settings')
  await page.getByRole('button', { name: '샘플 데이터 불러오기' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '진행' }).click()
  await page.goto('/')
  const dashboard = Number((await stat(page, '의무교육 미이수').innerText()).replace('명', ''))
  await page.goto('/#/training?tab=mandatory')
  await expect(page.locator('.dept-people a').first()).toBeVisible()
  const links = await page.locator('.dept-people a').allInnerTexts()
  const hrefs = await page.locator('.dept-people a').evaluateAll((els) => els.map((el) => el.getAttribute('href')))
  expect(links.length).toBeGreaterThan(0)
  expect(new Set(hrefs).size).toBe(dashboard)
})

test('④ 휴가를 입력하면 연차 잔여가 바로 바뀌고, 취소하면 원래대로 돌아온다 (flows.spec.js에서 확인)', async () => {
  test.info().annotations.push({ type: '확인 위치', description: 'e2e/flows.spec.js 「휴가를 입력하면…」' })
})

test('⑤ 평가 회차를 확정하면 점수를 고칠 수 없다 (flows.spec.js에서 확인)', async () => {
  test.info().annotations.push({ type: '확인 위치', description: 'e2e/flows.spec.js 「확정한 평가 회차는…」' })
})

test('⑥ 새로고침해도 기록이 남고, 백업 파일로 다른 PC(새 브라우저)에 옮길 수 있다', async ({ page, browser }) => {
  await setupDepartments(page)
  await importCsv(page)
  await page.reload()
  await page.goto('/')
  await expect(stat(page, '재직 인원')).toHaveText('30명')
  await page.goto('/#/settings')
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '백업 내려받기' }).click()])
  const file = await download.path()
  const other = await (await browser.newContext()).newPage()
  await other.goto('/#/settings')
  await other.getByLabel('백업 파일 불러오기').setInputFiles(file)
  await other.getByRole('dialog').getByRole('button', { name: '진행' }).click()
  await expect(other.getByText('백업을 불러왔습니다.')).toBeVisible()
  await other.goto('/')
  await expect(stat(other, '재직 인원')).toHaveText('30명')
})
