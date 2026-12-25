/**
 * 인사관리·개발 통합시스템 - 구글 시트 연동 서버
 * 설치: 구글 시트 → 확장 프로그램 → Apps Script에 이 폴더의 파일(Code, SyncLogic, Sheet, Certificate, Survey, Mail)을 붙여넣고
 *       setup()을 한 번 실행한 뒤 웹 앱으로 배포한다. 실행 로그에 나온 접속 키를 프로그램 설정에 입력한다.
 * 모든 요청은 POST(본문 JSON)이며, 접속 키(스크립트 속성 APP_TOKEN)가 맞아야 처리한다.
 */

var LOCK_WAIT_MS = 20000
var WRITE_ACTIONS = { push: true, replaceAll: true, createSurvey: true, setSurveyOpen: true, sendSurveyMail: true }

function doGet() {
  return jsonOutput({ ok: true, app: 'hr-web', message: '이 주소는 인사관리 프로그램 전용입니다. 요청은 POST로 보내세요.' })
}

function doPost(e) {
  return jsonOutput(handleRequest(e && e.postData ? e.postData.contents : ''))
}

function jsonOutput(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON)
}

function fail(code, error) {
  return { ok: false, code: code, error: error }
}

function handleRequest(body) {
  var request = parseRequest(body)
  if (!request.ok) return fail('BAD_REQUEST', request.error)
  var props = PropertiesService.getScriptProperties()
  if (!checkToken(request.value.token, props.getProperty('APP_TOKEN'))) return fail('UNAUTHORIZED', '접속 키가 맞지 않습니다.')
  var handlers = {
    ping: handlePing, pull: handlePull, push: handlePush, replaceAll: handleReplaceAll, readCertificate: handleReadCertificate,
    createSurvey: handleCreateSurvey, surveyResult: handleSurveyResult, setSurveyOpen: handleSetSurveyOpen,
    mailQuota: handleMailQuota, sendSurveyMail: handleSendSurveyMail,
  }
  var action = request.value.action
  var handler = handlers[action]
  if (!handler) return fail('UNKNOWN_ACTION', '알 수 없는 요청입니다. Apps Script를 최신 버전으로 다시 배포하세요.')
  // 쓰기는 한 번에 하나씩 처리한다. 읽기는 잠금 없이 처리해서 다른 기기가 기다리지 않는다.
  var lock = WRITE_ACTIONS[action] ? LockService.getScriptLock() : null
  if (lock && !lock.tryLock(LOCK_WAIT_MS)) return fail('BUSY', '다른 기기가 저장하는 중입니다. 잠시 후 다시 시도하세요.')
  try {
    return handler(request.value, props)
  } catch (error) {
    // 자세한 내용은 서버 로그에만 남기고, 프로그램에는 일반 메시지만 보낸다
    console.error('요청 처리 실패:', action, error && error.stack ? error.stack : error)
    return fail('SERVER_ERROR', '서버에서 처리하지 못했습니다. 잠시 후 다시 시도하세요.')
  } finally {
    if (lock) {
      SpreadsheetApp.flush()
      lock.releaseLock()
    }
  }
}

// 시트 데이터 묶음의 이름. 전체 바꾸기를 하면 새로 정해져서, 다른 기기가 처음부터 다시 받게 한다.
function getDataVersion(props) {
  var version = props.getProperty('DATA_VERSION')
  if (!version) {
    version = Utilities.getUuid()
    props.setProperty('DATA_VERSION', version)
  }
  return version
}

function getRevision(props) {
  return Number(props.getProperty('REVISION') || 0)
}

function bumpRevision(props) {
  var next = getRevision(props) + 1
  props.setProperty('REVISION', String(next))
  return next
}

function setup() {
  TABLES.forEach(function (name) {
    getTableSheet(name)
  })
  var props = PropertiesService.getScriptProperties()
  if (!props.getProperty('APP_TOKEN')) props.setProperty('APP_TOKEN', Utilities.getUuid().replace(/-/g, ''))
  getDataVersion(props)
  console.log('설치 완료. 프로그램 설정에 입력할 접속 키: ' + props.getProperty('APP_TOKEN'))
}

/** 접속 키가 노출되었을 때 실행: 새 접속 키를 만든다. 모든 PC에서 새 키를 다시 입력해야 한다. */
function rotateToken() {
  var props = PropertiesService.getScriptProperties()
  props.setProperty('APP_TOKEN', Utilities.getUuid().replace(/-/g, ''))
  console.log('새 접속 키: ' + props.getProperty('APP_TOKEN'))
}
