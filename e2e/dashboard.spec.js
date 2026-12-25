// Step 5 대시보드 재설계: 질문 3개
import { expect, test } from '@playwright/test'
import { loadSample } from './helpers.js'

test.beforeEach(async ({ page }) => {
  await loadSample(page)
  await page.goto('/#/')
})

test('질문 3개가 보이고 부서별 인원 표는 없다. 휴가 종류는 드러나지 않는다', async ({ page }) => {
  for (const name of ['이번 주에 챙겨야 할 일은?', '휴가가 몰리는 주는?', '지각·결근이 늘어난 부서는?']) {
    await expect(page.getByRole('heading', { name })).toBeVisible()
  }
  await expect(page.getByRole('heading', { name: /부서별 인원/ })).toHaveCount(0)
  await expect(page.locator('main')).not.toContainText(/병가|연차|반차/)
})

test('막대를 누르면 옆 명단이 그 주로 바뀌고, 다시 누르면 처음 명단으로 돌아온다', async ({ page }) => {
  const bar = page.locator('.week-bar.peak').first()
  const count = Number(await bar.locator('.week-count').innerText())
  const list = page.locator('.week-people')
  await expect(list.getByRole('heading')).toHaveText('이번 주·다음 주 휴가')
  const before = await list.innerText()
  await bar.click()
  await expect(bar).toHaveAttribute('aria-pressed', 'true')
  await expect(list.locator('li')).toHaveCount(count)
  await expect(list.getByRole('heading')).toContainText(`휴가 ${count}명`)
  await bar.click()
  await expect(bar).toHaveAttribute('aria-pressed', 'false')
  expect(await list.innerText()).toBe(before)
})

test('요약 카드는 대시보드, 부서 상세, 직원 상세에서 같은 높이이고 이름 아래에 큰 숫자가 온다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  const ids = await page.evaluate(() => {
    const { departments, employees } = JSON.parse(localStorage.getItem('hr-web:v1'))
    return { dept: departments[0].id, employee: employees[0].id }
  })
  const heights = []
  for (const [path, heading] of [['/', '인사관리 대시보드'], [`/departments?id=${ids.dept}`, '부서 현황:'], [`/employee?id=${ids.employee}`, '(HR-1001)']]) {
    await page.goto(`/#${path}`)
    await expect(page.getByRole('heading', { level: 1 })).toContainText(heading)
    await expect(page.locator('.stat')).toHaveCount(4)
    const cards = await page.locator('.stat').evaluateAll((els) => els.map((el) => ({
      height: Math.round(el.getBoundingClientRect().height),
      stacked: el.querySelector('.stat-value').getBoundingClientRect().top >= el.querySelector('.stat-label').getBoundingClientRect().bottom,
    })))
    expect(cards.every((card) => card.stacked)).toBe(true)
    heights.push(...cards.map((card) => card.height))
  }
  expect(new Set(heights).size).toBe(1)
  expect(heights[0]).toBeGreaterThan(85)
})

test('PC(1280×800)에서 스크롤 없이 모두 보인다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(page.locator('.week-bar')).toHaveCount(8)
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(800)
})

test('의무교육 진행 막대의 길이와 글자가 이수 인원에 맞는다', async ({ page }) => {
  const items = page.locator('.course-progress')
  expect(await items.count()).toBeGreaterThan(0)
  const rows = await items.evaluateAll((els) => els.map((el) => ({
    text: el.querySelector('.course-count').textContent,
    track: Math.round(el.querySelector('.course-track').getBoundingClientRect().width),
    ratio: el.querySelector('.course-fill').getBoundingClientRect().width / el.querySelector('.course-track').getBoundingClientRect().width,
  })))
  // 막대끼리 길이를 비교할 수 있게 전체 길이가 같아야 한다
  expect(new Set(rows.map((r) => r.track)).size).toBe(1)
  rows.forEach(({ text, ratio }) => {
    const [, done, total] = text.match(/(\d+)\/(\d+)명 이수/)
    expect(ratio).toBeCloseTo(done / total, 1)
  })
})

test('할 일과 부서를 누르면 해당 화면으로 간다', async ({ page }) => {
  await page.locator('.todo a').first().click()
  await expect(page).toHaveURL(/#\/training\?tab=mandatory/)
  await page.goto('/#/')
  await page.getByRole('main').getByRole('link', { name: '품질', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('부서 현황: 품질')
})

test('휴대폰 폭에서도 화면이 옆으로 넘치지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await expect(page.locator('.week-bar')).toHaveCount(8)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
})
