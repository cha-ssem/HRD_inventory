// 시스템 아키텍처의 구성도(SVG). 좌표는 1200×640 기준
import { ACTIONS, AI_MODEL_NAME, SYNC_TIMES } from '../../data/architecture.js'
import { MENU_GROUPS } from '../menu.js'

const s = (tag, attrs = {}, ...children) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
  Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, String(value)))
  el.append(...children.flat())
  return el
}

const text = (x, y, value, className = '') => s('text', { x, y, class: className }, value)

// 제목 한 줄과 설명 여러 줄이 든 칸. kind: '' · hot(분홍) · dashed(점선), center: 가운데 맞춤
const node = ([x, y, width, height], title, lines = [], { kind = '', center = false } = {}) => {
  const left = center ? x + width / 2 : x + 14
  const first = y + (height - (lines.length + 1) * 18) / 2 + 14
  const align = center ? 'middle' : ''
  return s('g', { class: `map-node ${kind}` }, s('rect', { x, y, width, height, rx: 8 }),
    text(left, first, title, `strong ${align}`), lines.map((line, i) => text(left, first + 18 * (i + 1), line, `sub ${align}`)))
}

// 남색 제목 줄이 있는 큰 칸
const frame = ([x, y, width, height], title) => s('g', { class: 'map-frame' },
  s('rect', { x, y, width, height, rx: 12 }), s('path', { d: `M${x} ${y + 30}v-18a12 12 0 0 1 12-12h${width - 24}a12 12 0 0 1 12 12v18z` }), text(x + 16, y + 21, title, 'strong'))

// ends: end(끝에 화살표) · both(양쪽)
const line = (d, kind = '', ends = 'end') => s('path', {
  d, class: `map-line ${kind}`, 'marker-end': `url(#map-${kind === 'hot' ? 'hot' : 'ink'})`, ...(ends === 'both' ? { 'marker-start': 'url(#map-ink)' } : {}),
})

const marker = (id, size) => s('marker', { id: `map-${id}`, viewBox: '0 0 10 10', refX: 9, refY: 5, markerUnits: 'userSpaceOnUse', markerWidth: size, markerHeight: size, orient: 'auto-start-reverse' },
  s('path', { d: 'M0 0L10 5L0 10z', class: `map-tip ${id}` }))

const users = () => [
  text(20, 62, '사용하는 곳', 'strong'),
  node([20, 80, 170, 64], '인사 담당자 PC', ['입력·보고서·증명서'], { center: true }), line('M190 112H238'),
  node([20, 164, 170, 64], '다른 담당자 PC', ['같은 시트에 연결'], { center: true }), line('M190 196H238'),
]

const browser = () => {
  const menus = MENU_GROUPS.map(({ items }) => items.map(([, label]) => label).join(' · '))
  const count = MENU_GROUPS.flatMap(({ items }) => items).length
  return [
    frame([240, 40, 480, 410], '브라우저 앱 · 웹페이지 파일 1개 (Vite 빌드, 순수 JS)'),
    node([260, 82, 440, 68], `화면 · 메뉴 ${count}개와 설정`, menus), line('M480 150V170'),
    node([260, 172, 440, 56], '계산과 입력 검사 (src/domain)', ['연차 · 의무교육 이수율 · 교육 추천 · 근속 · 보고서 집계']),
    line('M370 228V250'), text(379, 244, '저장', 'sub'),
    node([260, 252, 246, 78], '브라우저 저장소 (localStorage)', ['직원 · 교육 · 근태 · 평가', '증명서 · 설문 · 연결 설정'], { kind: 'hot' }),
    node([518, 252, 182, 78], '화면 안에서 끝나는 일', ['수료증 사진 가리기', 'QR 코드 · A4 인쇄 · CSV'], { kind: 'dashed' }),
    line('M370 330V352', 'hot'), text(381, 346, '바뀐 기록', 'sub'),
    node([260, 354, 440, 80], '동기화 엔진 (src/sync)', [`입력 ${SYNC_TIMES.afterInputSeconds}초 뒤 · ${SYNC_TIMES.everySeconds / 60}분마다 · 인터넷이 돌아올 때`, '탭이 여러 개여도 한 탭만 · 겹친 기록은 따로 보관'], { kind: 'hot' }),
  ]
}

const server = () => [
  line('M700 380H778', 'hot'), line('M778 408H702', 'hot'),
  text(749, 371, 'push', 'strong hot middle'), text(749, 427, 'pull', 'strong hot middle'), text(749, 344, 'HTTPS', 'sub middle'),
  frame([780, 196, 186, 254], 'Apps Script 웹 앱'),
  s('g', { class: 'map-list' }, s('rect', { x: 781, y: 226, width: 184, height: 223, rx: 11 }),
    ['doPost 한 곳에서 받음', '① 접속 키 확인', '② 쓰기는 하나씩 잠금', `③ 요청 ${ACTIONS.length}가지 처리`].map((value, i) => text(796, 252 + i * 25, value)),
    ['ping · pull · push', 'readCertificate', 'createSurvey', 'sendSurveyMail …'].map((value, i) => text(796, 360 + i * 20, value, 'sub'))),
]

const services = () => [
  node([1000, 30, 190, 214], '구글 시트 (탭 13개)', ['employees · departments', 'courses · enrollments', 'attendance · leaves', 'leaveTypes · issuances', 'competencies · cycles', 'reviews · surveys', 'settings', '모든 PC의 공동 원본']),
  line('M930 196V137H998', '', 'both'), text(936, 126, '읽기·쓰기', 'sub'),
  node([1000, 256, 190, 56], 'Claude API', ['수료증 사진 읽기']), line('M966 284H998', '', 'both'),
  node([1000, 324, 190, 56], '구글 폼', ['만족도조사 · 직원이 응답']), line('M966 352H998', '', 'both'),
  node([1000, 392, 190, 56], '메일 (MailApp)', ['설문 응답 주소 안내']), line('M966 420H998'),
  text(1000, 474, 'API 키는 스크립트 속성에만', 'sub'),
]

const release = () => [
  s('path', { d: 'M20 500H1190', class: 'map-divider' }), text(20, 526, '배포', 'strong'),
  node([20, 544, 170, 60], '개발 PC', ['git push main'], { center: true }), line('M190 574H238'),
  node([240, 544, 140, 60], 'GitHub 저장소', ['main 브랜치'], { center: true }), line('M380 574H418'),
  node([420, 544, 150, 60], 'GitHub Actions', ['검사 → 빌드'], { center: true }), line('M570 574H608'),
  node([610, 544, 140, 60], 'GitHub Pages', ['파일 1개 제공'], { center: true }), line('M680 544V452'), text(690, 478, '앱 내려받기', 'sub'),
  node([788, 544, 170, 60], 'Apps Script 배포', ['편집기에서 따로'], { center: true, kind: 'dashed' }), line('M873 544V452', 'dashed'),
]

const LABEL = `담당자 PC의 브라우저 앱이 브라우저 저장소에 먼저 저장하고, 동기화 엔진이 Apps Script 웹 앱과 기록을 주고받는다. Apps Script는 구글 시트, Claude API(${AI_MODEL_NAME}), 구글 폼, 메일과 이어진다. 웹페이지는 GitHub Actions가 검사하고 빌드해 GitHub Pages로 배포한다.`

export const architectureMap = () => s('svg', { viewBox: '0 0 1200 620', role: 'img', 'aria-label': LABEL, class: 'arch-map' },
  s('defs', {}, marker('ink', 8), marker('hot', 12)), users(), browser(), server(), services(), release())
