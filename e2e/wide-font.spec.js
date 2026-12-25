// 한글 글꼴이 넓은 PC에서도 입력 화면이 한 화면에 들어오는지, 글자 간격을 넓혀 확인한다
import { expect, test } from '@playwright/test'
import { loadSample, pickEmployee } from './helpers.js'

test('글꼴이 넓어도 입력 화면과 목록이 PC(1280×800)에서 스크롤 없이 보인다', async ({ page }) => {
  await loadSample(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  for (const [path, name, heading] of [['/attendance?tab=attendance', '근태 입력'], ['/attendance?tab=leave', '휴가 입력'], ['/training', '수강 기록 입력'], ['/courses', '', '과정 목록'], ['/departments', '', '전체 부서 비교'], ['/settings', '시트 연결'], ['/settings?tab=org', '부서 추가'], ['/settings?tab=leave', '연차 규칙']]) {
    await page.goto(`/#${path}`)
    await expect(name ? page.getByRole('form', { name }) : page.getByRole('heading', { name: heading })).toBeVisible()
    const height = await page.evaluate(() => {
      document.querySelectorAll('main, main *').forEach((el) => { el.style.letterSpacing = '0.15em' })
      return document.documentElement.scrollHeight
    })
    expect({ path, fits: height <= 800 }).toEqual({ path, fits: true })
  }
})

test('글꼴이 넓어도 모든 부서 상세가 스크롤 없이 보인다', async ({ page }) => {
  await loadSample(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  const depts = await page.evaluate(() => JSON.parse(localStorage.getItem('hr-web:v1')).departments.map(({ id, name }) => ({ id, name })))
  for (const { id, name } of depts) {
    await page.goto(`/#/departments?id=${id}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`부서 현황: ${name}`)
    const height = await page.evaluate(() => {
      document.querySelectorAll('main, main *').forEach((el) => { el.style.letterSpacing = '0.15em' })
      return document.documentElement.scrollHeight
    })
    expect({ name, fits: height <= 800 }).toEqual({ name, fits: true })
  }
})

test('글꼴이 넓어도 점수 칸과 저장 버튼이 한 화면에 보인다', async ({ page }) => {
  await loadSample(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/#/reviews')
  for (const cycle of ['2026 하반기 (진행)', '2026 상반기 (확정)']) {
    await page.getByLabel('평가 회차').selectOption({ label: cycle })
    await pickEmployee(page, 1)
    const bottom = await page.evaluate(() => {
      document.querySelectorAll('main, main *').forEach((el) => { el.style.letterSpacing = '0.15em' })
      return document.querySelector('.score-entry').getBoundingClientRect().bottom
    })
    expect({ cycle, fits: bottom <= 800 }).toEqual({ cycle, fits: true })
  }
})
