import './styles/base.css'
import './styles/header.css'
import './styles/dashboard.css'
import './styles/print.css'
import './styles/issue.css'
import './styles/survey.css'
import faviconUrl from './assets/barcode-logo-black.png'
import { STORAGE_KEY, createStorage, getBrowserStorageBackend } from './data/storage.js'
import { browserCtx, createStore } from './data/store.js'
import { todayISO } from './domain/dates.js'
import { clear, h } from './ui/dom.js'
import { createSyncClient } from './sync/client.js'
import { SYNC_CONFLICTS_KEY, SYNC_KEY, SYNC_STATUS_KEY, createSyncEngine } from './sync/engine.js'
import { captureDrafts, isSaving, rememberBases, restoreDrafts } from './ui/drafts.js'
import { toast } from './ui/feedback.js'
import { renderSyncBar } from './ui/syncBar.js'
import { renderAttendance } from './ui/views/attendanceView.js'
import { renderCourses } from './ui/views/coursesView.js'
import { renderDashboard } from './ui/views/dashboardView.js'
import { renderEmployeeDetail } from './ui/views/employeeDetail.js'
import { renderEmployees } from './ui/views/employeesView.js'
import { renderError, renderRecovery } from './ui/views/recoveryView.js'
import { renderDepartments } from './ui/views/departmentsView.js'
import { renderIssue } from './ui/views/issueView.js'
import { renderReports } from './ui/views/reportsView.js'
import { renderReviews } from './ui/views/reviewsView.js'
import { renderSettings } from './ui/views/settingsView.js'
import { renderSurvey } from './ui/views/surveyView.js'
import { renderTraining } from './ui/views/trainingView.js'

// 묶음마다 색을 달리하고, 휴대폰에서는 묶음마다 한 줄로 보인다. 설정은 오른쪽 위 톱니바퀴(index.html)
const MENU_GROUPS = [
  { name: '인사', items: [['/', '인사관리 대시보드'], ['/employees', '직원 관리'], ['/departments', '부서 현황'], ['/attendance', '근태·휴가'], ['/issue', '증명서 발급']] },
  { name: '교육·평가', items: [['/courses', '교육과정 대시보드'], ['/training', '교육 이력'], ['/survey', '설문 설정'], ['/reviews', '역량 평가'], ['/reports', '보고서 작성']] },
]

const ROUTES = {
  '/': renderDashboard,
  '/employees': renderEmployees,
  '/employee': renderEmployeeDetail,
  '/departments': renderDepartments,
  '/courses': renderCourses,
  '/training': renderTraining,
  '/attendance': renderAttendance,
  '/issue': renderIssue,
  '/survey': renderSurvey,
  '/reviews': renderReviews,
  '/reports': renderReports,
  '/settings': renderSettings,
}

const NAV_PARENT = { '/employee': '/employees' }

const parseHash = () => {
  const raw = window.location.hash.replace(/^#/, '') || '/'
  const [path, query = ''] = raw.split('?')
  return { path: ROUTES[path] ? path : '/', params: Object.fromEntries(new URLSearchParams(query)) }
}

const store = createStore({ storage: createStorage(getBrowserStorageBackend()), ctx: browserCtx() })
// 구글 시트 연결 (Step 2-1). 연결하지 않았으면 아무 요청도 보내지 않는다.
const sync = createSyncEngine({ store, kv: getBrowserStorageBackend(), createClient: (config, options) => createSyncClient({ ...config, ...options }), timers: window })
// 브라우저 탭 아이콘 (부품·현장점검 통합관리와 같은 로고)
document.getElementById('app-icon')?.setAttribute('href', faviconUrl)
const app = document.getElementById('app')
const nav = document.getElementById('nav')
// 표 제목 줄을 메뉴 바로 아래에 고정하도록 메뉴 높이를 알려 준다 (글꼴과 창 너비에 따라 달라진다)
const topbar = document.querySelector('.topbar')
new ResizeObserver(() => document.documentElement.style.setProperty('--topbar-height', `${topbar.offsetHeight}px`)).observe(topbar)
const syncbar = document.getElementById('syncbar')
const settingsLink = document.getElementById('settings-link')

const navigate = (hash) => {
  window.location.hash = hash
}

const markCurrent = (el, isCurrent) => {
  el.classList.toggle('active', isCurrent)
  if (isCurrent) el.setAttribute('aria-current', 'page')
  else el.removeAttribute('aria-current')
}

const renderNav = (path) => {
  const current = NAV_PARENT[path] ?? path
  clear(nav).append(...MENU_GROUPS.map(({ name, items }) =>
    h('div', { class: 'nav-group', role: 'group', 'aria-label': name }, items.map(([href, label]) => {
      const link = h('a', { href: `#${href}` }, label)
      markCurrent(link, href === current)
      return link
    }))))
  markCurrent(settingsLink, current === '/settings')
}

// 저장 데이터를 읽지 못했으면 복구 화면만, 화면 오류가 나면 하얀 화면 대신 안내를 보여 준다 (2-0 리뷰 H1·M1)
const pickView = (path) => (store.status().locked ? renderRecovery : ROUTES[path])

const render = () => {
  const { path, params } = parseHash()
  renderNav(path)
  const context = { store, sync, state: store.getState(), params, today: todayISO(), navigate, rerender: render }
  const view = (() => {
    try {
      return pickView(path)(context)
    } catch {
      return renderError(context)
    }
  })()
  clear(app).append(view)
  rememberBases(app)
}

// 데이터가 바뀌어 다시 그릴 때: 보던 화면 그대로이므로 입력 중인 내용을 지킨다. 전체 교체(백업·초기화)는 새로 시작한다
const composing = { active: false, waiting: null }
const renderKeepingDrafts = (kind) => {
  if (kind === 'replace') return render()
  // 한글을 조합하는 중에 칸을 바꾸면 글자가 깨지므로 조합이 끝난 뒤 그린다. 내가 저장한 것은 바로 그린다
  if (composing.active && !isSaving()) {
    composing.waiting = kind
    return undefined
  }
  const kept = captureDrafts(app, kind)
  render()
  if (restoreDrafts(app, kept)) toast('고치던 칸의 저장된 값이 다른 곳에서 바뀌었습니다. 입력하던 내용은 그대로 두었으니 확인하고 저장해 주세요.', 'error')
  return undefined
}
app.addEventListener('compositionstart', () => { composing.active = true })
app.addEventListener('compositionend', () => {
  composing.active = false
  const kind = composing.waiting
  composing.waiting = null
  if (kind) setTimeout(() => renderKeepingDrafts(kind))
})

// 화면 위 연결 상태 줄 (Step 2-2). 입력해서 보낼 건수가 바뀔 때, 상태가 바뀔 때, 「N분 전」을 고치려고 30초마다 다시 그린다.
const renderBar = () => renderSyncBar(syncbar, sync)
store.subscribe((_, kind) => renderKeepingDrafts(kind))
store.subscribe(renderBar)
// 시트 연결 상태가 바뀌면 상태 줄과 설정 화면만 다시 그린다
// 겹친 기록이 새로 생기면 어느 화면에 있든 알린다 (Step 2-3)
const seen = { conflicts: sync.getStatus().conflicts.length }
sync.subscribe((status) => {
  if (status.conflicts.length > seen.conflicts) toast(`다른 PC에서 먼저 고친 기록과 겹친 것이 ${status.conflicts.length - seen.conflicts}건 있습니다. 설정에서 확인해 주세요.`, 'error')
  seen.conflicts = status.conflicts.length
  renderBar()
  if (parseHash().path === '/settings') renderKeepingDrafts('sync')
})
window.setInterval(renderBar, 30_000)

// 다른 탭에서 저장하면 이 탭 화면도 바로 최신 내용으로 바꾼다 (2-0 리뷰 H2)
window.addEventListener('storage', (event) => {
  // 다른 탭이 시트와 맞춘 결과도 이 탭 상태 줄에 보여 준다 (Step 2-2)
  if ([SYNC_KEY, SYNC_STATUS_KEY, SYNC_CONFLICTS_KEY].includes(event.key)) return sync.refresh()
  if (event.key !== STORAGE_KEY && event.key !== null) return
  if (store.sync()) toast('다른 탭에서 바뀐 내용을 불러왔습니다.')
})
window.addEventListener('hashchange', () => {
  render()
  window.scrollTo(0, 0)
})
render()
renderBar()
sync.start()
