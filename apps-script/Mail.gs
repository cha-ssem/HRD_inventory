/**
 * 인사관리 구글 시트 연동 - 만족도조사 메일 보내기 (mailQuota, sendSurveyMail)
 * 받는 주소, 제목, 내용은 프로그램이 보내지 않는다. 시트에 있는 직원과 설문에서 서버가 직접 찾아 정한다.
 */

var MAIL_MAX_RECIPIENTS = 10
var MAIL_CACHE_SECONDS = 21600
var MAIL_SCOPE = 'https://www.googleapis.com/auth/script.send_mail'
var MAIL_ADDRESS = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/
var MAIL_FORM_URL = /^https:\/\/(docs\.google\.com\/forms\/|forms\.gle\/)[\w\-./?=&%]*$/

function isMailPermissionError(error) {
  return /permission|authoriz|scope|권한|승인/i.test(String(error && error.message))
}

function withMailAccess(work) {
  try {
    return work()
  } catch (error) {
    if (!isMailPermissionError(error)) throw error
    console.error('메일 권한 오류:', error.message)
    return fail('NO_PERMISSION', '메일 보내기 권한이 없습니다. Apps Script에서 checkMailSetup을 한 번 실행해 권한을 승인해 주세요.')
  }
}

function recordsById(table) {
  var byId = {}
  readTable(table).rows.forEach(function (row) {
    var record = parseData(row)
    if (record) byId[row.id] = record
  })
  return byId
}

function mailRequestProblem(req) {
  if (typeof req.requestId !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(req.requestId)) return '요청 번호가 올바르지 않습니다.'
  if (typeof req.surveyId !== 'string' || !req.surveyId) return '설문 번호가 올바르지 않습니다.'
  if (!Array.isArray(req.recipients) || !req.recipients.length || req.recipients.length > MAIL_MAX_RECIPIENTS) return '받는 사람은 한 번에 1명에서 ' + MAIL_MAX_RECIPIENTS + '명까지입니다.'
  var bad = req.recipients.some(function (r) {
    return !r || typeof r.employeeId !== 'string' || !r.employeeId || r.employeeId.length > 100 || (r.to !== 'company' && r.to !== 'personal')
  })
  return bad ? '받는 사람 형식이 올바르지 않습니다.' : ''
}

function mailSurveyProblem(survey, props) {
  if (!survey) return '시트에서 설문을 찾을 수 없습니다. 시트와 맞춘 뒤 다시 시도해 주세요.'
  if (survey.cancelled || survey.closed) return '마감하거나 취소한 설문은 보낼 수 없습니다.'
  if (!MAIL_FORM_URL.test(String(survey.url)) || !props.getProperty('SURVEY_' + survey.formId)) return '이 프로그램에서 만든 설문이 아닙니다.'
  return ''
}

// 화면의 미리보기(src/domain/surveyMail.js의 mailText)와 같은 글이어야 한다. 검사에서 둘을 견준다
function surveyMailText(survey, name) {
  return {
    subject: '[설문 요청] ' + survey.title,
    body: [
      name + ' 님, 안녕하세요.', '', '교육에 참여해 주셔서 감사합니다.', survey.title + '에 답해 주세요.', '',
      survey.url, '', '응답 마감일: ' + survey.dueDate, '이름과 이메일은 받지 않으므로 편하게 답해 주세요.',
    ].join('\n'),
  }
}

// 한 사람에게 보낸다. 보냈으면 빈 글자, 아니면 이유
function mailOne(survey, employee, to, senderName) {
  if (!employee || employee.status === '퇴사') return '재직 중인 직원이 아닙니다.'
  var address = String((to === 'personal' ? employee.personalEmail : employee.companyEmail) || '')
  if (!MAIL_ADDRESS.test(address)) return '메일 주소가 없거나 형식이 틀립니다.'
  var text = surveyMailText(survey, employee.name)
  try {
    MailApp.sendEmail({ to: address, subject: text.subject, body: text.body, name: senderName })
    return ''
  } catch (error) {
    if (isMailPermissionError(error)) throw error
    console.error('메일 보내기 실패:', error.message)
    return '구글이 메일을 보내지 못했습니다.'
  }
}

function senderNameOf(settings) {
  var company = settings && settings.company
  return String((company && company.name) || '').replace(/[\r\n]+/g, ' ').trim() || '교육 담당자'
}

function handleMailQuota() {
  return withMailAccess(function () { return { ok: true, remaining: MailApp.getRemainingDailyQuota() } })
}

// 응답이 끊겨 같은 요청을 다시 받으면 이미 보낸 사람에게는 또 보내지 않는다 (doPost가 잠금 안에서 부른다)
function handleSendSurveyMail(req, props) {
  var problem = mailRequestProblem(req)
  if (problem) return fail('BAD_REQUEST', problem)
  var survey = recordsById('surveys')[req.surveyId]
  var surveyProblemText = mailSurveyProblem(survey, props)
  if (surveyProblemText) return fail('NOT_FOUND', surveyProblemText)
  return withMailAccess(function () {
    var cache = CacheService.getScriptCache()
    var keyOf = function (r) { return ['mail', req.requestId, r.to, r.employeeId].join('-') }
    var waiting = req.recipients.filter(function (r) { return !cache.get(keyOf(r)) })
    var remaining = MailApp.getRemainingDailyQuota()
    if (remaining < waiting.length) return fail('MAIL_QUOTA', '오늘 보낼 수 있는 메일이 ' + remaining + '통 남았습니다. 받는 사람을 줄이거나 내일 다시 보내 주세요.')
    var employees = recordsById('employees')
    var senderName = senderNameOf(recordsById('settings').settings)
    var sent = []
    var failed = []
    req.recipients.forEach(function (r) {
      var reason = cache.get(keyOf(r)) ? '' : mailOne(survey, employees[r.employeeId], r.to, senderName)
      if (reason) {
        failed.push({ employeeId: r.employeeId, reason: reason })
        return
      }
      cache.put(keyOf(r), '1', MAIL_CACHE_SECONDS)
      sent.push(r.employeeId)
    })
    return { ok: true, sent: sent, failed: failed, remaining: MailApp.getRemainingDailyQuota() }
  })
}

// 처음 한 번 직접 실행해 메일 보내기 권한을 승인한다. 메일은 보내지 않는다
function checkMailSetup() {
  ScriptApp.requireScopes(ScriptApp.AuthMode.FULL, [MAIL_SCOPE])
  console.log('메일을 보낼 준비가 되었습니다. 오늘 보낼 수 있는 수: ' + MailApp.getRemainingDailyQuota() + '. [배포 관리]에서 「새 버전」으로 배포하세요.')
}
