import './styles/base.css'
import { createStorage, getBrowserStorageBackend } from './data/storage.js'
import { browserCtx, createStore } from './data/store.js'
import { todayISO } from './domain/dates.js'
import { clear, h } from './ui/dom.js'
import { renderAttendance } from './ui/views/attendanceView.js'
import { renderCourses } from './ui/views/coursesView.js'
import { renderDashboard } from './ui/views/dashboardView.js'
import { renderEmployeeDetail } from './ui/views/employeeDetail.js'
import { renderEmployees } from './ui/views/employeesView.js'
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

const render = () => {
  const { path, params } = parseHash()
  renderNav(path)
  const view = ROUTES[path]({ store, state: store.getState(), params, today: todayISO(), navigate, rerender: render })
  clear(app).append(view)
}

store.subscribe(render)
window.addEventListener('hashchange', () => {
  render()
  window.scrollTo(0, 0)
})
render()
