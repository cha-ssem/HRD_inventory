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
  await expect(page.locator('.dept-compare tbody tr')).toHaveCount(5)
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
  await expect(panel).toContainText(`${Number(date.slice(5, 7))}/${Number(date.slice(8))}`)
  await expect(page.locator('main')).not.toContainText('병가')
})

test('PC(1280×800)에서 전체 비교와 모든 부서 상세가 스크롤 없이 보인다', async ({ page }) => {
  await loadSample(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/#/departments')
  const height = () => page.evaluate(() => document.documentElement.scrollHeight)
  expect(await height()).toBeLessThanOrEqual(800)
  const depts = await page.locator('.dept-compare tbody a').evaluateAll((els) => els.map((el) => [el.textContent, el.getAttribute('href')]))
  expect(depts).toHaveLength(5)
  for (const [name, href] of depts) {
    await page.goto(`/${href}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`부서 현황: ${name}`)
    expect({ name, fits: (await height()) <= 800 }).toEqual({ name, fits: true })
  }
})

test('직원이 9명인 부서도 스크롤 없이 보인다', async ({ page }) => {
  await loadSample(page)
  // 다른 부서 직원 3명을 6명인 부서로 옮긴다
  const id = await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('hr-web:v1'))
    const target = data.departments.find((d) => d.name === '경영지원').id
    const moving = data.employees.filter((e) => e.deptId !== target && e.status === '재직').slice(0, 3).map((e) => e.id)
    localStorage.setItem('hr-web:v1', JSON.stringify({ ...data, employees: data.employees.map((e) => (moving.includes(e.id) ? { ...e, deptId: target } : e)) }))
    return target
  })
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(`/#/departments?id=${id}`)
  await page.reload()
  await expect(page.locator('.dept-members tbody tr')).toHaveCount(9)
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(800)
})

test('직원 표의 남은 의무교육 수와 과정별 미이수자가 서로 맞는다', async ({ page }) => {
  await loadSample(page)
  await page.goto('/#/departments')
  await page.getByRole('main').getByRole('link', { name: '경영지원' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('부서 현황: 경영지원')
  const remaining = await page.locator('.dept-members tbody tr').evaluateAll((els) => els.map((tr) => [tr.querySelector('a').textContent, parseInt(tr.cells[4].textContent, 10) || 0]))
  const missing = await page.locator('.course-note a').allInnerTexts()
  expect(missing.length).toBeGreaterThan(0)
  remaining.forEach(([name, count]) => expect([name, missing.filter((m) => m === name).length]).toEqual([name, count]))
  await page.locator('.course-note a').first().click()
  await expect(page).toHaveURL(/#\/employee\?/)
})

test('최근 6개월 근태는 오래된 달부터 가로로 놓인다', async ({ page }) => {
  await loadSample(page)
  await page.goto('/#/departments')
  await page.getByRole('main').getByRole('link', { name: '품질' }).click()
  const panel = page.locator('.panel', { hasText: '최근 6개월 근태' })
  await expect(panel.locator('thead th')).toHaveCount(7)
  const now = await page.evaluate(() => `${new Date().getMonth() + 1}월`)
  await expect(panel.locator('thead th').last()).toHaveText(now)
  await expect(panel.locator('tbody tr td:first-child')).toHaveText(['지각', '조퇴', '결근'])
})

test('부서가 없거나 주소가 틀리면 안내한다', async ({ page }) => {
  await page.goto('/#/departments')
  await expect(page.getByText('사용 중인 부서가 없습니다.')).toBeVisible()
  await page.goto('/#/departments?id=none')
  await expect(page.getByText('부서를 찾을 수 없습니다.')).toBeVisible()
})

test('첫 화면에 전체 값, 막대, 미이수자, 근태 추이가 보인다', async ({ page }) => {
  await loadSample(page)
  await page.goto('/#/departments')
  await expect(stat(page, '전체 재직 인원')).toHaveText('28명')
  const rates = await page.locator('.dept-compare tbody tr').evaluateAll((rows) => rows.map((tr) => ({
    rate: Number.parseFloat(tr.querySelector('.rate-cell').textContent), low: tr.querySelector('.rate-cell').classList.contains('low'), fill: tr.querySelector('.rate-cell .course-fill').style.width,
  })))
  const min = Math.min(...rates.map((r) => r.rate))
  for (const { rate, low, fill } of rates) expect({ low, fill }).toEqual({ low: rate === min, fill: `${rate}%` })
  await expect(page.locator('.dept-trend tbody tr')).toHaveCount(5)
  const missing = page.locator('.panel', { hasText: '의무교육을 못 마친 직원' })
  await missing.getByRole('link').first().click()
  await expect(page).toHaveURL(/#\/employee\?/)
})

test('미이수자가 많은 부서는 네 명까지만 이름을 보이고 나머지는 상세로 이어진다', async ({ page }) => {
  await loadSample(page)
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('hr-web:v1'))
    localStorage.setItem('hr-web:v1', JSON.stringify({ ...data, enrollments: [] }))
  })
  await page.reload()
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/#/departments')
  const line = page.locator('.missing-list li').first()
  await expect(line.getByRole('link')).toHaveCount(5)
  await expect(line.getByRole('link').last()).toHaveText('외 2명')
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(800)
  await line.getByRole('link').last().click()
  await expect(page).toHaveURL(/#\/departments\?id=/)
})

test('상세의 이수율과 교육 카드에 회사 전체 값이 함께 보인다', async ({ page }) => {
  await loadSample(page)
  await page.goto('/#/departments')
  const total = await page.locator('.stat-value').allInnerTexts()
  await page.locator('.dept-compare tbody a').first().click()
  await expect(page.locator('.stat-note')).toHaveText([`전체 ${total[2]}`, `전체 ${total[3]}`])
})
