// 화면 검사용 가짜 시트: 실제 apps-script 코드를 가짜 Google 서비스 위에서 돌린다
import { expect } from '@playwright/test'
import { loadAppsScript } from '../tests/support/fakeGoogle.js'

export const TOKEN = 'k'.repeat(32)
export const SHEET_URL = 'https://script.google.com/macros/s/E2E_TEST_DEPLOY/exec'

// fetch: 가짜 AI 응답 (수료증 읽기 검사). 실제 AI는 부르지 않는다
export const createFakeSheet = ({ fetch, properties = {} } = {}) => {
  const gs = loadAppsScript({ properties: { APP_TOKEN: TOKEN, ...properties }, ...(fetch ? { fetch } : {}) })
  const state = { failStatus: 0 }
  const attach = (context) => context.route('https://script.google.com/**', async (route) => {
    if (state.failStatus) return route.fulfill({ status: state.failStatus, body: 'error' })
    const body = JSON.parse(route.request().postData() ?? '{}')
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(gs.post(body)) })
  })
  return { gs, attach, fail: (status) => { state.failStatus = status } }
}

export const connectSheet = async (page) => {
  await page.goto('/#/settings')
  const form = page.getByRole('form', { name: '시트 연결' })
  await form.getByLabel('Apps Script 웹 앱 주소').fill(SHEET_URL)
  await form.getByLabel('접속 키').fill(TOKEN)
  await form.getByRole('button', { name: '연결' }).click()
  await expect(page.getByText(/시트와 맞췄습니다|어느 쪽 데이터를 쓸지/).first()).toBeVisible()
}

export const syncBar = (page) => page.getByLabel('시트 연결 상태')
