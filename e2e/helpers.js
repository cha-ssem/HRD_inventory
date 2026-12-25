export const loadSample = async (page) => {
  await page.goto('/#/settings')
  await page.getByRole('button', { name: '샘플 데이터 불러오기' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '진행' }).click()
  await page.getByText('샘플 데이터를 불러왔습니다.').waitFor()
}

export const stat = (page, label) => page.locator('.stat', { hasText: label }).locator('.stat-value')

// 역량 평가 → 점수·결과의 왼쪽 직원 목록
export const scoreRows = (page) => page.locator('.score-list tbody tr')
export const pickEmployee = (page, index) => scoreRows(page).nth(index).getByRole('button').click()
export const pickedRow = (page) => page.locator('.score-list tr:has([aria-pressed=true])')
export const pickedEmployee = (page) => page.locator('.score-list [aria-pressed=true]')
