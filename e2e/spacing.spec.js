// 화면마다 여백과 줄 간격이 같은 기준을 따르는지. 보고서는 인쇄할 문서 모양이라 뺀다
import { expect, test } from '@playwright/test'
import { loadSample } from './helpers.js'

const PATHS = ['/', '/employees', '/departments', '/attendance', '/attendance?tab=leave', '/attendance?tab=monthly', '/attendance?tab=balance', '/courses', '/training', '/training?tab=mandatory', '/training?tab=certificate', '/reviews', '/reviews?tab=results', '/reviews?tab=needs', '/reviews?tab=compare', '/reviews?tab=setup', '/settings', '/settings?tab=org', '/settings?tab=leave']

const measure = (page) => page.evaluate(() => {
  const seen = (el) => el.offsetHeight > 0
  const panels = [...document.querySelectorAll('main .panel')].filter(seen)
  // 버튼·입력 칸이 없고 글자가 한 줄인 줄만 잰다
  const rows = [...document.querySelectorAll('main tbody tr')].filter((tr) => seen(tr) && !tr.querySelector('button:not(.btn-pick), input, select, div:not(.course-name)'))
  return {
    top: [...new Set(panels.map((el) => getComputedStyle(el).paddingTop))],
    titles: [...new Set(panels.map((el) => el.querySelector('h2')).filter(Boolean).map((el) => getComputedStyle(el).fontSize))],
    row: rows.length ? Math.min(...rows.map((tr) => Math.round(tr.getBoundingClientRect().height))) : null,
    height: document.documentElement.scrollHeight,
  }
})

test.beforeEach(async ({ page }) => {
  await loadSample(page)
  await page.setViewportSize({ width: 1280, height: 800 })
})

test('모든 화면의 칸 여백이 요약 카드와 같고, 표 한 줄이 33px 이상이며, 스크롤이 없다', async ({ page }) => {
  const card = await page.goto('/#/').then(() => page.locator('.stat').first().evaluate((el) => getComputedStyle(el).paddingTop))
  for (const path of PATHS) {
    await page.goto(`/#${path}`)
    await expect(page.locator('main .panel:not(.fold-panel)').first()).toBeVisible()
    const { top, titles, row, height } = await measure(page)
    expect({ path, top, titles, rowOk: row === null || row >= 33, fits: height <= 800 }).toEqual({ path, top: [card], titles: ['16.8px'], rowOk: true, fits: true })
  }
})

test('부서 상세와 직원 상세는 한 줄이 29px이고, 직원이 8명 이상인 부서만 더 촘촘하다', async ({ page }) => {
  const ids = await page.evaluate(() => {
    const { departments, employees } = JSON.parse(localStorage.getItem('hr-web:v1'))
    return { dept: departments[4].id, employee: employees[0].id }
  })
  for (const path of [`/departments?id=${ids.dept}`, `/employee?id=${ids.employee}`]) {
    await page.goto(`/#${path}`)
    await expect(page.locator('.stat')).toHaveCount(4)
    const { top, row } = await measure(page)
    expect({ path, top, row }).toEqual({ path, top: ['16px'], row: 29 })
  }
  await page.evaluate((target) => {
    const data = JSON.parse(localStorage.getItem('hr-web:v1'))
    const moving = data.employees.filter((e) => e.deptId !== target && e.status === '재직').slice(0, 2).map((e) => e.id)
    localStorage.setItem('hr-web:v1', JSON.stringify({ ...data, employees: data.employees.map((e) => (moving.includes(e.id) ? { ...e, deptId: target } : e)) }))
  }, ids.dept)
  await page.goto(`/#/departments?id=${ids.dept}`)
  await page.reload()
  await expect(page.locator('.dept-members tbody tr')).toHaveCount(8)
  expect((await measure(page)).row).toBe(26)
})

test('직원이 30명이어도 긴 목록이 한 화면에 들어온다', async ({ page }) => {
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('hr-web:v1'))
    const extra = [1, 2].map((i) => ({ ...data.employees[0], id: `extra-${i}`, empNo: `HR-200${i}`, name: `추가${i}` }))
    localStorage.setItem('hr-web:v1', JSON.stringify({ ...data, employees: [...data.employees, ...extra] }))
  })
  await page.reload()
  for (const path of ['/employees', '/attendance?tab=monthly', '/attendance?tab=balance']) {
    await page.goto(`/#${path}`)
    await expect(page.locator('main tbody tr')).toHaveCount(30)
    expect({ path, fits: (await measure(page)).height <= 800 }).toEqual({ path, fits: true })
    // 글꼴이 넓은 PC
    await page.evaluate(() => document.querySelectorAll('main, main *').forEach((el) => { el.style.letterSpacing = '0.15em' }))
    expect({ path, wide: (await measure(page)).height <= 800 }).toEqual({ path, wide: true })
  }
})
