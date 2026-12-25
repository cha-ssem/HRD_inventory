// 역량 평가: 한 화면 배치, 역량별 추천 직원, 접힌 역량 등록 양식
import { expect, test } from '@playwright/test'
import { loadSample, pickedEmployee, pickEmployee, scoreRows } from './helpers.js'

const height = (page) => page.evaluate(() => document.documentElement.scrollHeight)
const summaryRows = (page) => page.locator('.needs-table tbody tr')
const people = (page) => page.locator('.needs-people')
const openTab = async (page, tab, label) => {
  await page.goto(`/#/reviews?tab=${tab}`)
  await expect(page.getByRole('tab', { selected: true })).toHaveText(label)
}

test.beforeEach(async ({ page }) => {
  await loadSample(page)
  await page.setViewportSize({ width: 1280, height: 800 })
})

test('탭이 세 개이고, 직원 목록이 긴 점수·결과 말고는 PC(1280×800)에서 스크롤이 없다', async ({ page }) => {
  await openTab(page, 'score', '점수·결과')
  await expect(page.getByRole('tab')).toHaveText(['점수·결과', '교육 추천·전후 비교', '역량 항목·회차'])
  for (const [tab, label] of [['needs', '교육 추천·전후 비교'], ['compare', '교육 추천·전후 비교'], ['setup', '역량 항목·회차']]) {
    await openTab(page, tab, label)
    expect({ tab, fits: await height(page) <= 800 }).toEqual({ tab, fits: true })
  }
  await openTab(page, 'results', '점수·결과')
})

const entryFits = (page) => page.locator('.score-entry').evaluate((el) => {
  const { top, bottom } = el.getBoundingClientRect()
  return top >= document.querySelector('.topbar').getBoundingClientRect().bottom && bottom <= window.innerHeight
})

test('진행 중인 회차와 확정한 회차 모두 점수 칸이 한 화면에 보이고, 목록을 내려도 남는다', async ({ page }) => {
  await openTab(page, 'score', '점수·결과')
  for (const cycle of ['2026 하반기 (진행)', '2026 상반기 (확정)']) {
    await page.getByLabel('평가 회차').selectOption({ label: cycle })
    await pickEmployee(page, 1)
    await expect(page.getByRole('form', { name: '역량 점수 입력' })).toBeVisible()
    expect({ cycle, fits: await entryFits(page) }).toEqual({ cycle, fits: true })
    await page.evaluate(() => window.scrollTo(0, 300))
    await expect.poll(() => entryFits(page)).toBe(true)
    await page.evaluate(() => window.scrollTo(0, 0))
  }
})

test('평균은 처음에 숨겨져 있고, 평균순으로 고르면 보이며 순서대로 놓인다', async ({ page }) => {
  await openTab(page, 'score', '점수·결과')
  await page.getByLabel('평가 회차').selectOption({ label: '2026 상반기 (확정)' })
  const head = page.locator('.score-list thead th')
  const show = page.getByLabel('평균 보기')
  await expect(head).toHaveText(['이름', '부서', '상태'])
  await show.check()
  await expect(head).toHaveText(['이름', '부서', '상태', '평균'])
  await show.uncheck()
  await page.getByLabel('순서').selectOption({ label: '평균 높은 순' })
  await expect(show).toBeChecked()
  const averages = (await page.locator('.score-list tbody td:last-child').allInnerTexts()).filter((t) => t !== '-').map(Number)
  expect(averages.length).toBeGreaterThan(20)
  expect(averages).toEqual(averages.toSorted((a, b) => b - a))
  await show.uncheck()
  await expect(page.getByLabel('순서')).toHaveValue('')
  await expect(head).toHaveCount(3)
})

test('적던 의견은 상태·순서·평균 보기를 바꿔도 남고, 상태로 거르면 그 직원만 나온다', async ({ page }) => {
  await openTab(page, 'score', '점수·결과')
  await pickEmployee(page, 0)
  const name = await pickedEmployee(page).innerText()
  const comment = page.getByRole('form', { name: '역량 점수 입력' }).getByLabel(/의견/).first()
  await comment.fill('적던 의견')
  await page.getByLabel('평균 보기').check()
  await page.getByLabel('순서').selectOption({ label: '평균 낮은 순' })
  await page.locator('.filters').getByLabel('상태').selectOption('미입력')
  await expect(scoreRows(page).first()).toContainText('미입력')
  expect((await page.locator('.score-list tbody td:nth-child(3)').allInnerTexts()).every((t) => t === '미입력')).toBe(true)
  await expect(comment).toHaveValue('적던 의견')
  await expect(page.locator('.score-entry h3').first()).toContainText(name)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('퇴사한 직원은 점수를 볼 수만 있다', async ({ page }) => {
  await openTab(page, 'score', '점수·결과')
  await page.getByLabel('평가 회차').selectOption({ label: '2026 상반기 (확정)' })
  const name = await scoreRows(page).first().getByRole('button').innerText()
  await page.evaluate((who) => {
    const data = JSON.parse(localStorage.getItem('hr-web:v1'))
    localStorage.setItem('hr-web:v1', JSON.stringify({ ...data, employees: data.employees.map((e) => (e.name === who ? { ...e, status: '퇴사', leaveDate: '2026-12-01' } : e)) }))
  }, name)
  await page.reload()
  await page.getByLabel('평가 회차').selectOption({ label: '2026 상반기 (확정)' })
  const row = scoreRows(page).filter({ hasText: name })
  await expect(row).toContainText('퇴사')
  await row.getByRole('button').click()
  await expect(page.locator('.score-entry')).toContainText('퇴사한 직원이라 볼 수만 있습니다.')
  await expect(page.locator('.score-entry').getByRole('combobox').first()).toBeDisabled()
  await expect(page.getByRole('form', { name: '확정 후 수정본' })).toHaveCount(0)
})

test('역량을 누르면 그 역량이 낮은 직원이 나오고, 전체 직원도 볼 수 있다', async ({ page }) => {
  await openTab(page, 'needs', '교육 추천·전후 비교')
  const rows = summaryRows(page)
  for (let i = 0; i < await rows.count(); i += 1) {
    const button = rows.nth(i).getByRole('button')
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    const low = parseInt(await rows.nth(i).locator('td').nth(2).innerText(), 10)
    await expect(people(page).getByRole('heading')).toContainText(`${await button.innerText()}`)
    await expect(people(page).locator('tbody a')).toHaveCount(low)
  }
  await page.getByRole('button', { name: /전체 직원/ }).click()
  await expect(people(page).getByRole('columnheader', { name: '낮은 역량' })).toBeVisible()
  await expect(page.locator('.needs-table [aria-pressed=true]')).toHaveCount(1)
  expect(await people(page).locator('tbody a').evaluateAll((els) => els.filter((el) => el.getClientRects().length > 1).length)).toBe(0)
  // 다시 누르면 닫히고, 다른 화면에 다녀오면 이름이 숨겨져 있다
  await page.getByRole('button', { name: /전체 직원/ }).click()
  await expect(people(page)).toHaveCount(0)
  await rows.first().getByRole('button').click()
  await expect(people(page)).toBeInViewport()
  await expect(rows.first().getByRole('button')).toBeFocused()
  // 누른 역량이 위 메뉴에 가려지지 않는다
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  await expect(people(page).locator('tbody tr').first()).toBeInViewport({ ratio: 1 })
  await page.getByRole('tab', { name: '점수·결과' }).click()
  await page.getByRole('tab', { name: '교육 추천·전후 비교' }).click()
  await expect(rows).toHaveCount(6)
  await expect(people(page)).toHaveCount(0)
})

test('역량 등록 양식은 접혀 있고, 수정을 누르면 펼쳐지며 저장하면 접힌다', async ({ page }) => {
  await openTab(page, 'setup', '역량 항목·회차')
  await expect(page.getByRole('form', { name: '역량 항목 등록' })).toBeHidden()
  await page.getByText('역량 등록', { exact: true }).click()
  await expect(page.getByRole('form', { name: '역량 항목 등록' })).toBeVisible()
  await page.locator('tr', { hasText: '협업' }).getByRole('button', { name: '수정' }).click()
  const form = page.getByRole('form', { name: '역량 항목 수정' })
  await expect(form.getByLabel('역량 이름')).toBeFocused()
  await form.getByLabel('설명').fill('함께 해결')
  await form.getByRole('button', { name: '저장' }).click()
  await expect(form).toHaveCount(0)
  await expect(page.locator('tr', { hasText: '협업' })).toContainText('함께 해결')
})

test('역량 항목 표의 버튼 글자가 꺾이지 않고, 사용 중지한 항목이 표시된다', async ({ page }) => {
  await openTab(page, 'setup', '역량 항목·회차')
  const row = page.locator('tr', { hasText: '협업' })
  for (const width of [1280, 900, 375]) {
    await page.setViewportSize({ width, height: 800 })
    expect((await row.getByRole('button', { name: '수정' }).boundingBox()).height).toBeLessThan(36)
  }
  await row.getByRole('button', { name: '수정' }).click()
  const form = page.getByRole('form', { name: '역량 항목 수정' })
  await form.getByRole('checkbox', { name: '사용 중' }).uncheck()
  await form.getByRole('button', { name: '저장' }).click()
  await expect(row).toContainText('사용 중지')
})
