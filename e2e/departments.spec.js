// Step 5 부서 현황
import { expect, test } from '@playwright/test'
import { loadSample, stat } from './helpers.js'

test('대시보드에서 부서 현황으로, 다시 직원 상세로 이어진다', async ({ page }) => {
  await loadSample(page)
  await page.goto('/#/')
  await page.getByRole('main').getByRole('link', { name: '생산', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('부서 현황: 생산')
  await expect(stat(page, '재직 인원')).toHaveText('6명')
  await page.getByRole('link', { name: '김하늘' }).first().click()
  await expect(page).toHaveURL(/#\/employee\?/)
})

test('전체 비교에서 부서를 고르고, 상세에서 다른 부서로 바꾼다', async ({ page }) => {
  await loadSample(page)
  await page.getByRole('navigation').getByRole('link', { name: '부서 현황' }).click()
  await expect(page.locator('main tbody tr')).toHaveCount(5)
  await page.getByRole('main').getByRole('link', { name: '설비' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('부서 현황: 설비')
  await page.getByLabel('부서').selectOption({ label: '품질' })
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('부서 현황: 품질')
  await page.getByRole('link', { name: '직원 목록' }).click()
  await expect(page).toHaveURL(/#\/employees\?dept=/)
})

test('휴가 예정에 휴가 종류가 드러나지 않는다', async ({ page }) => {
  await loadSample(page)
  await page.goto('/#/attendance?tab=leave')
  await page.locator('main select[name=employeeId]').selectOption({ label: '김하늘 (HR-1001)' })
  await page.locator('main select[name=leaveTypeId]').selectOption({ label: '병가' })
  const date = await page.evaluate(() => {
    const d = new Date()
    d.setDate(d.getDate() + 3)
    while ([0, 6].includes(d.getDay())) d.setDate(d.getDate() + 1)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  })
  await page.locator('main input[name=startDate]').fill(date)
  await page.locator('main input[name=endDate]').fill(date)
  await page.locator('main form button[type=submit]').click()
  await page.goto('/#/')
  await page.getByRole('main').getByRole('link', { name: '생산', exact: true }).click()
  const panel = page.locator('.panel', { hasText: '휴가 예정' })
  await expect(panel).toContainText(date)
  await expect(page.locator('main')).not.toContainText('병가')
})

test('부서가 없거나 주소가 틀리면 안내한다', async ({ page }) => {
  await page.goto('/#/departments')
  await expect(page.getByText('사용 중인 부서가 없습니다.')).toBeVisible()
  await page.goto('/#/departments?id=none')
  await expect(page.getByText('부서를 찾을 수 없습니다.')).toBeVisible()
})

test('노트북 화면(1280px)에서 메뉴와 연결 상태가 한 줄에 들어간다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/#/departments')
  await expect(page.locator('.syncbar')).toContainText('이 PC에만 저장 중')
  // PC마다 한글 글꼴의 폭이 다르다(Windows·Linux가 더 넓음). 한 글자가 글자 크기만큼 넓은 경우까지 확인한다
  await page.evaluate(() => {
    const context = document.createElement('canvas').getContext('2d')
    context.font = `100px ${getComputedStyle(document.body).fontFamily}`
    const spacing = Math.max(0, 1 - context.measureText('가').width / 100)
    document.querySelectorAll('.topbar *').forEach((el) => { el.style.letterSpacing = `${spacing}em` })
  })
  expect((await page.locator('.topbar').boundingBox()).height).toBeLessThan(70)
})
