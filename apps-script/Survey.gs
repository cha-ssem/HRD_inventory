/**
 * 인사관리 구글 시트 연동 - 구글 폼 설문 만들기, 결과 모으기, 마감 (createSurvey, surveyResult, setSurveyOpen)
 * 이름과 이메일은 받지 않는다. 응답이 적으면 누구의 답인지 짐작할 수 있으므로 응답 수만 돌려준다.
 */

var SURVEY_MIN_RESPONSES = 5
var SURVEY_MAX_QUESTIONS = 20
var SURVEY_MAX_TITLE = 100
var SURVEY_MAX_TEXT = 200
var SURVEY_MAX_DESCRIPTION = 500
var SURVEY_MAX_ANSWERS = 300
var SURVEY_MAX_ANSWER_LENGTH = 500
var SURVEY_CACHE_SECONDS = 21600
var FORM_SCOPE = 'https://www.googleapis.com/auth/forms'

function isShortText(value, max) {
  return typeof value === 'string' && value.trim() !== '' && value.length <= max
}

function surveyProblem(req) {
  if (typeof req.requestId !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(req.requestId)) return '요청 번호가 올바르지 않습니다.'
  if (!isShortText(req.title, SURVEY_MAX_TITLE)) return '설문 제목이 없거나 너무 깁니다.'
  if (!isShortText(req.description, SURVEY_MAX_DESCRIPTION)) return '설문 안내가 없거나 너무 깁니다.'
  if (!Array.isArray(req.questions) || !req.questions.length || req.questions.length > SURVEY_MAX_QUESTIONS) return '문항은 1개에서 ' + SURVEY_MAX_QUESTIONS + '개까지 넣을 수 있습니다.'
  var bad = req.questions.some(function (q) {
    return !q || (q.type !== 'scale' && q.type !== 'text') || !isShortText(q.text, SURVEY_MAX_TEXT)
  })
  return bad ? '문항 형식이 올바르지 않습니다.' : ''
}

// 권한을 승인하지 않았으면 무엇을 해야 하는지 알려 준다. 다른 오류는 그대로 넘긴다
function withFormAccess(work) {
  try {
    return work()
  } catch (error) {
    if (!/permission|authoriz|scope|권한|승인/i.test(String(error && error.message))) throw error
    console.error('구글 폼 권한 오류:', error.message)
    return fail('NO_PERMISSION', '구글 폼 권한이 없습니다. Apps Script에서 checkSurveySetup을 한 번 실행해 권한을 승인해 주세요.')
  }
}

function addQuestion(form, question) {
  if (question.type === 'text') return form.addParagraphTextItem().setTitle(question.text).setRequired(false)
  return form.addScaleItem().setTitle(question.text).setBounds(1, 5).setLabels('전혀 아니다', '매우 그렇다').setRequired(true)
}

// 응답이 늦어 다시 누른 같은 요청이면 폼을 또 만들지 않고 먼저 만든 것을 돌려준다 (doPost가 잠금 안에서 부른다)
function handleCreateSurvey(req, props) {
  var problem = surveyProblem(req)
  if (problem) return fail('BAD_REQUEST', problem)
  var cache = CacheService.getScriptCache()
  var key = 'survey-' + req.requestId
  var known = cache.get(key)
  if (known) return JSON.parse(known)
  return withFormAccess(function () {
    var form = FormApp.create(req.title, true)
    form.setDescription(req.description).setCollectEmail(false).setAllowResponseEdits(false).setShowLinkToRespondAgain(false)
      .setConfirmationMessage('응답해 주셔서 감사합니다.')
    req.questions.forEach(function (question) { addQuestion(form, question) })
    var answer = { ok: true, formId: form.getId(), url: form.getPublishedUrl(), editUrl: form.getEditUrl() }
    // 이 프로그램이 만든 폼만 읽고 닫을 수 있게 번호를 남긴다
    props.setProperty('SURVEY_' + answer.formId, '1')
    cache.put(key, JSON.stringify(answer), SURVEY_CACHE_SECONDS)
    return answer
  })
}

function withSurveyForm(req, props, work) {
  if (typeof req.formId !== 'string' || !/^[A-Za-z0-9_-]{10,100}$/.test(req.formId)) return fail('BAD_REQUEST', '설문 번호가 올바르지 않습니다.')
  if (!props.getProperty('SURVEY_' + req.formId)) return fail('NOT_FOUND', '이 프로그램에서 만든 설문이 아닙니다.')
  return withFormAccess(function () { return work(FormApp.openById(req.formId)) })
}

// 문항 번호마다 받은 답을 모은다. 답하지 않은 문항은 빠지거나 빈 글자로 온다
function answersByItem(responses) {
  var answers = {}
  responses.forEach(function (response) {
    response.getItemResponses().forEach(function (item) {
      var value = String(item.getResponse()).trim()
      if (!value) return
      var id = String(item.getItem().getId())
      answers[id] = (answers[id] || []).concat([value])
    })
  })
  return answers
}

function scaleSummary(item, values) {
  var scale = item.asScaleItem()
  var low = scale.getLowerBound()
  var counts = []
  for (var point = low; point <= scale.getUpperBound(); point += 1) {
    counts.push(values.filter(function (value) { return Number(value) === point }).length)
  }
  return { type: 'scale', text: item.getTitle(), low: low, counts: counts }
}

// 의견은 가나다순으로 섞어, 같은 사람이 쓴 답끼리 이어 볼 수 없게 한다
function textSummary(item, values) {
  var answers = values.map(function (value) { return value.slice(0, SURVEY_MAX_ANSWER_LENGTH) }).sort()
  return { type: 'text', text: item.getTitle(), answers: answers.slice(0, SURVEY_MAX_ANSWERS), total: answers.length }
}

function handleSurveyResult(req, props) {
  return withSurveyForm(req, props, function (form) {
    var responses = form.getResponses()
    var base = { ok: true, count: responses.length, minimum: SURVEY_MIN_RESPONSES, open: form.isAcceptingResponses() }
    if (responses.length < SURVEY_MIN_RESPONSES) return base
    var answers = answersByItem(responses)
    base.questions = form.getItems().map(function (item) {
      var values = answers[String(item.getId())] || []
      if (item.getType() === FormApp.ItemType.SCALE) return scaleSummary(item, values)
      return item.getType() === FormApp.ItemType.PARAGRAPH_TEXT ? textSummary(item, values) : null
    }).filter(Boolean)
    return base
  })
}

function handleSetSurveyOpen(req, props) {
  if (typeof req.open !== 'boolean') return fail('BAD_REQUEST', '요청 형식이 올바르지 않습니다.')
  return withSurveyForm(req, props, function (form) {
    if (req.open) form.setPublished(true)
    form.setAcceptingResponses(req.open)
    return { ok: true, open: req.open }
  })
}

// 처음 한 번 직접 실행해 구글 폼 권한을 승인한다. 폼은 만들지 않는다
function checkSurveySetup() {
  ScriptApp.requireScopes(ScriptApp.AuthMode.FULL, [FORM_SCOPE])
  console.log('설문을 만들 준비가 되었습니다. [배포 관리]에서 「새 버전」으로 배포하세요.')
}
