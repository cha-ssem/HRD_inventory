// Step 2-4 완료 기준: 수료증 사진을 가려서 읽고, 잘못 읽은 값은 저장 전에 고칠 수 있다 (AI는 가짜 응답)
import { expect, test } from '@playwright/test'
import { loadSample } from './helpers.js'
import { connectSheet, createFakeSheet } from './sheetHelpers.js'

const reply = (reading) => ({ status: 200, body: { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(reading) }] } })

const setup = async (page, context, answer) => {
  const sent = []
  const sheet = createFakeSheet({
    properties: { ANTHROPIC_API_KEY: 'fake' },
    fetch: (url, options) => {
      sent.push(JSON.parse(options.payload))
      return answer(sent.length)
    },
  })
  await sheet.attach(context)
  await loadSample(page)
  await connectSheet(page)
  const data = await page.evaluate(() => JSON.parse(localStorage.getItem('hr-web:v1')))
  const employee = data.employees.find((e) => e.status !== '퇴사' && e.hireDate < '2025-01-01')
  const course = data.courses.find((c) => c.active)
  await page.goto('/#/training?tab=certificate')
  return { sent, sheet, employee, course }
}

// 흰 바탕에 글자 대신 파란 띠가 있는 800×600 사진
const photo = async (page) => {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    Object.assign(canvas, { width: 800, height: 600 })
    const g = canvas.getContext('2d')
    g.fillStyle = '#fff'
    g.fillRect(0, 0, 800, 600)
    g.fillStyle = '#00f'
    g.fillRect(0, 0, 800, 200)
    return canvas.toDataURL('image/png').split(',')[1]
  })
  return { name: 'certificate.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') }
}

const choose = async (page, employee) => {
  await page.locator('main select[name=employeeId]').selectOption(employee.id)
  await page.getByLabel('수료증 사진').setInputFiles(await photo(page))
}

// 사진 위쪽 1/4을 끌어서 가린다
const cover = async (page) => {
  const canvas = page.getByLabel('수료증 가리기')
  await canvas.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  const box = await canvas.boundingBox()
  await page.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.05)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.25, { steps: 4 })
  await page.mouse.up()
}

const pixels = (page, data, points) => page.evaluate(async ({ data, points }) => {
  const image = new Image()
  image.src = `data:image/jpeg;base64,${data}`
  await image.decode()
  const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height })
  const g = canvas.getContext('2d')
  g.drawImage(image, 0, 0)
  return points.map(([x, y]) => [...g.getImageData(Math.round(x * image.width), Math.round(y * image.height), 1, 1).data].slice(0, 3))
}, { data, points })

test('가린 사진만 보내고, 읽은 값을 고쳐서 기록한다', async ({ page, context }) => {
  const names = {}
  const { sent, employee, course } = await setup(page, context, () => reply({ isCertificate: true, title: names.title, date: '2026-11-02', hours: 80 }))
  names.title = course.title
  await expect(page.getByLabel('수료증 사진')).toBeDisabled()
  await choose(page, employee)
  const read = page.getByRole('button', { name: '읽기', exact: true })
  await expect(read).toBeDisabled()
  await cover(page)
  await page.getByLabel(/개인정보를 모두 가렸습니다/).check()
  await read.click()

  const form = page.getByRole('form', { name: '읽은 내용 확인' })
  await expect(form.getByLabel('교육일')).toHaveValue('2026-11-02')
  await expect(form.getByLabel('이수 시간')).toHaveValue('80')
  await expect(form.getByLabel('교육과정')).toHaveValue(course.id)
  const [masked, blue, white] = await pixels(page, sent[0].messages[0].content[0].source.data, [[0.3, 0.15], [0.8, 0.15], [0.5, 0.8]])
  expect(Math.max(...masked)).toBeLessThan(20)
  expect(blue[2]).toBeGreaterThan(200)
  expect(Math.min(...white)).toBeGreaterThan(235)
  expect(JSON.stringify(sent[0])).not.toContain(employee.name)

  // 읽기만 해서는 저장되지 않는다. 고친 뒤 [기록]을 눌러야 남는다
  const mine = () => page.evaluate((id) => JSON.parse(localStorage.getItem('hr-web:v1')).enrollments.filter((r) => r.employeeId === id && r.note === '수료증 확인'), employee.id)
  expect(await mine()).toEqual([])
  await form.getByLabel('이수 시간').fill('8')
  await form.getByRole('button', { name: '기록' }).click()
  await expect(page.getByText('수료증 교육을 기록했습니다.')).toBeVisible()
  expect(await mine()).toEqual([expect.objectContaining({ courseId: course.id, date: '2026-11-02', hours: 8, completed: true })])
  await expect(page.getByLabel('수료증 가리기')).toHaveCount(0)
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('data:image')
})

test('가리기를 바꾸면 확인을 다시 받고, 화면이 다시 그려져도 고치던 값이 남는다', async ({ page, context }) => {
  const { employee } = await setup(page, context, () => reply({ isCertificate: true, title: '처음 보는 교육', date: null, hours: null }))
  await choose(page, employee)
  const confirm = page.getByLabel(/개인정보를 모두 가렸습니다/)
  await confirm.check()
  await cover(page)
  await expect(confirm).not.toBeChecked()
  await confirm.check()
  await page.getByRole('button', { name: '읽기', exact: true }).click()
  const form = page.getByRole('form', { name: '읽은 내용 확인' })
  await expect(form).toContainText('읽지 못한 항목: 교육일, 이수 시간')
  await expect(form.getByLabel('교육과정')).toHaveValue('')
  await form.getByLabel('이수 시간').fill('6')
  await form.getByRole('link', { name: '새 과정으로 등록' }).click()
  await expect(page.getByRole('form', { name: '교육과정 등록' }).getByLabel('과정명')).toHaveValue('처음 보는 교육')
  await page.goBack()
  await expect(form.getByLabel('이수 시간')).toHaveValue('6')
  await expect(page.getByLabel('수료증 가리기')).toBeVisible()
})

test('실패하면 이유를 알리고 직접 입력하거나 다시 읽을 수 있다', async ({ page, context }) => {
  const { employee, sent } = await setup(page, context, (n) => (n === 1 ? { status: 529, body: {} } : reply({ isCertificate: true, title: '안전', date: '2026-10-01', hours: 2 })))
  await choose(page, employee)
  await page.getByLabel(/개인정보를 모두 가렸습니다/).check()
  await page.getByRole('button', { name: '읽기', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('AI가 붐벼')
  await expect(page.getByRole('form', { name: '읽은 내용 확인' })).toBeVisible()
  await page.getByRole('button', { name: '다시 읽기' }).click()
  await expect(page.getByLabel('교육일')).toHaveValue('2026-10-01')
  expect(sent).toHaveLength(2)
})

test('시트를 연결하지 않았으면 안내한다', async ({ page }) => {
  await loadSample(page)
  await page.goto('/#/training?tab=certificate')
  await expect(page.getByText(/구글 시트를 연결해야/)).toBeVisible()
})

test('L1 확인창을 Esc로 닫아도 창 요소가 남지 않는다', async ({ page }) => {
  await page.goto('/#/settings')
  await page.getByRole('button', { name: '샘플 데이터 불러오기' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog')).toHaveCount(0)
})
