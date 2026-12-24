export const loadSample = async (page) => {
  await page.goto('/#/settings')
  await page.getByRole('button', { name: '샘플 데이터 불러오기' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '진행' }).click()
  await page.getByText('샘플 데이터를 불러왔습니다.').waitFor()
}

export const stat = (page, label) => page.locator('.stat', { hasText: label }).locator('.stat-value')
