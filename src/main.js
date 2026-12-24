import './styles/base.css'
import { STORAGE_KEY, createStorage, getBrowserStorageBackend } from './data/storage.js'
import { browserCtx, createStore } from './data/store.js'
import { todayISO } from './domain/dates.js'
import { clear, h } from './ui/dom.js'
import { toast } from './ui/feedback.js'
import { renderAttendance } from './ui/views/attendanceView.js'
import { renderCourses } from './ui/views/coursesView.js'
import { renderDashboard } from './ui/views/dashboardView.js'
import { renderEmployeeDetail } from './ui/views/employeeDetail.js'
import { renderEmployees } from './ui/views/employeesView.js'
import { renderError, renderRecovery } from './ui/views/recoveryView.js'
import { renderReviews } from './ui/views/reviewsView.js'
import { renderSettings } from './ui/views/settingsView.js'
import { renderTraining } from './ui/views/trainingView.js'

const MENU = [
  ['/', '대시보드'],
  ['/employees', '직원 관리'],
  ['/courses', '교육과정'],
  ['/training', '교육 이력'],
  ['/attendance', '근태·휴가'],
  ['/reviews', '역량 평가'],
  ['/settings', '설정'],
]

const ROUTES = {
  '/': renderDashboard,
  '/employees': renderEmployees,
  '/employee': renderEmployeeDetail,
  '/courses': renderCourses,
  '/training': renderTraining,
  '/attendance': renderAttendance,
  '/reviews': renderReviews,
  '/settings': renderSettings,
}

const NAV_PARENT = { '/employee': '/employees' }

const parseHash = () => {
  const raw = window.location.hash.replace(/^#/, '') || '/'
  const [path, query = ''] = raw.split('?')
  return { path: ROUTES[path] ? path : '/', params: Object.fromEntries(new URLSearchParams(query)) }
}

const store = createStore({ storage: createStorage(getBrowserStorageBackend()), ctx: browserCtx() })
const app = document.getElementById('app')
const nav = document.getElementById('nav')

const navigate = (hash) => {
  window.location.hash = hash
}

const renderNav = (path) => {
  const current = NAV_PARENT[path] ?? path
  clear(nav).append(...MENU.map(([href, label]) =>
    h('a', { href: `#${href}`, class: href === current ? 'active' : '', 'aria-current': href === current ? 'page' : null }, label)))
}

// 저장 데이터를 읽지 못했으면 복구 화면만, 화면 오류가 나면 하얀 화면 대신 안내를 보여 준다 (2-0 리뷰 H1·M1)
const pickView = (path) => (store.status().locked ? renderRecovery : ROUTES[path])

const render = () => {
  const { path, params } = parseHash()
  renderNav(path)
  const context = { store, state: store.getState(), params, today: todayISO(), navigate, rerender: render }
  const view = (() => {
    try {
      return pickView(path)(context)
    } catch {
      return renderError(context)
    }
  })()
  clear(app).append(view)
}

store.subscribe(render)

// 다른 탭에서 저장하면 이 탭 화면도 바로 최신 내용으로 바꾼다 (2-0 리뷰 H2)
window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY && event.key !== null) return
  if (store.sync()) toast('다른 탭에서 바뀐 내용을 불러왔습니다.')
})
window.addEventListener('hashchange', () => {
  render()
  window.scrollTo(0, 0)
})
render()
