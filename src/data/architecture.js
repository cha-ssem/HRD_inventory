// 설정 → 시스템 아키텍처 문서의 내용. 기능이 바뀌면 함께 고친다.
// 시트 탭, 요청 이름, 저장소 키, 한도, 간격은 tests/unit/architecture.test.js가 실제 코드와 견준다
export const AI_MODEL_ID = 'claude-opus-5-6'
export const AI_MODEL_NAME = 'Claude Opus 5.6'
export const AI_DAILY_LIMIT = 30
export const PUSH_BATCH = 500
export const SCRIPT_FILES = ['Code', 'SyncLogic', 'Sheet', 'Certificate', 'Survey', 'Mail']
export const SYNC_TIMES = { afterInputSeconds: 3, everySeconds: 60 }
export const ACTIONS = ['ping', 'pull', 'push', 'replaceAll', 'readCertificate', 'createSurvey', 'surveyResult', 'setSurveyOpen', 'mailQuota', 'sendSurveyMail']

export const TITLE = '이 PC에 먼저 저장하고, 구글 시트로 여러 PC를 잇는 구조'
export const INTRO = '인사관리·개발 통합시스템은 따로 서버를 두지 않고 웹페이지 파일 하나로 배포합니다. 입력한 기록은 브라우저에 바로 저장되고, 동기화 엔진이 Apps Script(구글 시트에 붙은 서버)를 거쳐 구글 시트와 주고받습니다. 비밀 키나 구글 권한이 필요한 일(수료증 읽기, 설문 만들기, 메일)은 모두 Apps Script가 합니다.'
export const CAPTION = '분홍 선이 시스템의 중심입니다. 입력은 먼저 브라우저 저장소에 들어가고, 동기화 엔진이 다른 PC의 새 기록을 받은 뒤(pull) 이 PC에서 바뀐 기록만 보냅니다(push). 구글 시트가 모든 PC의 공동 원본입니다.'

// 제목은 [앞, 강조, 뒤]
export const PRINCIPLES = [
  { title: ['', '이 PC에 먼저', ' 저장'], text: '입력은 브라우저 저장소에 바로 들어가고 화면도 바로 바뀝니다. 인터넷이 끊겨도 계속 입력할 수 있고, 연결되면 알아서 보냅니다. 시트를 연결하지 않으면 이 PC에서만 씁니다.' },
  { title: ['', '기록만', ' 저장하고 나머지는 계산'], text: '연차 잔여, 이수율, 근속은 저장하지 않고 기록에서 매번 계산합니다. 잘못 넣은 근태·휴가·수강 기록은 지우지 않고 취소로 남겨, 언제 무엇이 바뀌었는지 알 수 있습니다.' },
  { title: ['비밀 키는 ', '서버 쪽에만', ''], text: '브라우저에는 웹 앱 주소와 접속 키만 둡니다. Claude API 키는 Apps Script 스크립트 속성에만 있고, 설문 메일은 시트에 등록된 재직·휴직자의 주소로만 나갑니다.' },
]

const MAIN = 'hr-web:v1'
const SYNCED = '동기화 엔진 · pull / push'
const LOCAL = '이 PC에만'
export const DATA_MAP = [
  { area: '직원·부서', key: MAIN, path: SYNCED, tabs: ['employees', 'departments'] },
  { area: '교육과정·수강 기록', key: MAIN, path: SYNCED, tabs: ['courses', 'enrollments'] },
  { area: '근태·휴가', key: MAIN, path: SYNCED, tabs: ['attendance', 'leaves', 'leaveTypes'] },
  { area: '역량 평가', key: MAIN, path: SYNCED, tabs: ['competencies', 'cycles', 'reviews'] },
  { area: '증명서 발급 대장', key: MAIN, path: SYNCED, tabs: ['issuances'] },
  { area: '설문 기록 (응답은 구글 폼에만)', key: MAIN, path: `${SYNCED}, createSurvey`, tabs: ['surveys'] },
  { area: '회사 정보·로고·직급·연차 규칙', key: MAIN, path: SYNCED, tabs: ['settings'] },
  { area: '연결 설정과 마지막으로 맞춘 상태', key: 'hr-web:v1:sync', path: LOCAL, tabs: [] },
  { area: '맞추기 결과와 다시 시도할 시각', key: 'hr-web:v1:sync-status', path: LOCAL, tabs: [] },
  { area: '다른 PC와 겹친 기록', key: 'hr-web:v1:sync-conflicts', path: `${LOCAL} (사람이 고를 때까지 보관)`, tabs: [] },
  { area: '마지막으로 고른 증명서 발급자', key: 'hr-web:issuer', path: LOCAL, tabs: [] },
]
export const DATA_NOTE = '시트의 탭은 모두 다섯 칸(id, rev, updatedAt, summary, data)이고, 기록 한 건은 data 칸 하나에 통째로 들어갑니다. 그래서 직원 메일처럼 항목이 늘어도 시트 구조는 그대로입니다. 새 탭이 생길 때는 Apps Script를 다시 배포합니다.'

// hot: 분홍으로 강조할 단계
export const RECORD_STEPS = [
  { title: '화면에서 입력', text: '입력 검사를 통과한 기록만 받습니다.' },
  { title: '브라우저 저장소에 저장', text: '화면이 바로 바뀝니다. 인터넷 연결과 상관없습니다.', hot: true },
  { title: `${SYNC_TIMES.afterInputSeconds}초 뒤, 또는 ${SYNC_TIMES.everySeconds / 60}분마다 맞추기 시작`, text: '새 기록을 먼저 받고, 바뀐 기록을 보냅니다. 탭이 여러 개면 한 탭만 합니다.', hot: true },
  { title: 'Apps Script가 접속 키를 확인하고 잠근 뒤 시트에 기록', text: `한 번에 ${PUSH_BATCH}건까지. 두 PC가 동시에 보내도 하나씩 처리합니다.` },
  { title: '다른 PC가 다음 차례에 새 기록을 받음', text: '같은 기록을 따로 고쳤으면 먼저 올린 내용을 두고, 설정에서 비교해 고릅니다.', hot: true },
]
export const CODE_STEPS = [
  { title: '개발 PC에서 main 브랜치에 올리기' },
  { title: 'GitHub Actions가 규칙 검사 → 화면 검사 → 빌드', text: '하나라도 실패하면 배포하지 않습니다.' },
  { title: 'GitHub Pages에 웹페이지 파일 1개 게시', text: '보통 3분 안에 끝납니다.' },
  { title: '각 PC에서 새로고침하면 새 버전', text: '열어 둔 화면은 새로고침하기 전까지 이전 버전입니다.' },
  { title: 'Apps Script는 편집기에서 따로 배포', text: '서버 파일(.gs)이 바뀔 때만, 웹페이지보다 먼저 합니다.' },
]

export const CODE_TREE = [
  ['src/ui/views', '메뉴 화면과 상세, 입력 화면'],
  ['src/ui', '표, 입력 칸, 안내 창, 사진 가리기 등 함께 쓰는 조각'],
  ['src/domain', '화면과 분리된 계산과 입력 검사. 연차, 의무교육, 평가, 증명서, 보고서'],
  ['src/data', '브라우저 저장소, 상태 관리, 샘플 데이터'],
  ['src/sync', '동기화 엔진, 받은 기록 합치기, 겹친 기록, 한 탭 잠금'],
  ['src/styles', '화면 모양과 A4 인쇄 모양'],
  ['apps-script', `웹 앱 서버 파일 ${SCRIPT_FILES.length}개. ${SCRIPT_FILES.join(', ')}`],
  ['tests · e2e', '규칙 검사(Vitest)와 화면 검사(Playwright)'],
]
export const COUNTS = { unit: 568, screen: 180, asOf: '2026-12-25' }

export const OPERATIONS = [
  ['접속 키', 'PC마다 설정 화면에서 넣습니다. 새어 나갔으면 Apps Script에서 rotateToken을 실행하고 모든 PC에 새 키를 넣습니다.'],
  ['수료증 읽기', `모든 PC를 합쳐 하루 ${AI_DAILY_LIMIT}장까지입니다. 이름과 생년월일은 화면에서 가린 뒤 보냅니다.`],
  ['설문 메일', '시트 주인의 구글 계정으로 나갑니다. 하루에 보낼 수 있는 수는 구글이 정합니다.'],
  ['시트 직접 고치기', '시트는 프로그램이 관리합니다. 시트에서 직접 고치지 말고 화면에서 고칩니다. summary 칸은 사람이 알아보는 용도입니다.'],
  ['새 버전 반영', '배포한 뒤 열어 둔 화면은 새로고침해야 새 기능이 보입니다.'],
  ['백업', '설정 화면에서 백업 파일을 내려받고 되돌릴 수 있습니다. 백업 파일에는 직원 정보가 들어 있으니 따로 보관합니다.'],
]
