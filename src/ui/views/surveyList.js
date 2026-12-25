// 만든 설문 목록과 결과. 결과는 저장하지 않고 이 화면에서만 기억한다
import { cancelSurvey, resultView, setSurveyClosed, surveyList, surveyStatus } from '../../domain/surveys.js'
import { badge, button, createViewState, section, table } from '../components.js'
import { h } from '../dom.js'
import { confirmDialog, runAction, toast } from '../feedback.js'
import { mailPanel, openMail } from './surveyMail.js'
import { copyLink, sharePanel } from './surveyShare.js'

const TONE = { '응답 받는 중': 'ok', '마감일 지남': 'warn', 마감: 'muted', 취소: 'muted' }
// shareId: 응답 링크 칸을 연 설문. mailId: 메일 보내기 칸을 연 설문. results: { 설문 번호: 서버가 준 결과 }. busy: 서버 답을 기다리는 설문 번호
const view = createViewState({ shareId: '', mailId: '', pickedId: '', results: {}, busy: '' })
const onSurveyPage = () => window.location.hash.startsWith('#/survey')

// 응답 링크 칸, 메일 칸, 결과 칸은 한 번에 하나만 보여 준다
export const showShare = (shareId) => view.set({ shareId, mailId: '', pickedId: '' })
const showMail = (context, survey) => {
  view.set({ shareId: '', mailId: survey.id, pickedId: '' })
  openMail(context, survey)
}

// 서버에 묻는 동안 버튼을 막고, 끝나면 다시 그린다
const whileBusy = async (survey, rerender, work) => {
  view.set({ busy: survey.id })
  rerender()
  const result = await work()
  view.set({ busy: '' })
  if (!result.ok) toast(result.error, 'error')
  return result
}
const redraw = (rerender) => (onSurveyPage() ? rerender() : undefined)

const loadResult = async ({ sync, rerender }, survey) => {
  const result = await whileBusy(survey, rerender, () => sync.surveyResult(survey.formId))
  if (result.ok) view.set({ shareId: '', mailId: '', pickedId: survey.id, results: { ...view.get().results, [survey.id]: result } })
  redraw(rerender)
}

const setOpen = async ({ store, sync, rerender }, survey, open) => {
  const result = await whileBusy(survey, rerender, () => sync.setSurveyOpen(survey.formId, open))
  if (result.ok) runAction(store, (s, ctx) => setSurveyClosed(s, survey.id, !open, ctx), open ? '다시 응답을 받습니다.' : '응답을 마감했습니다.')
  redraw(rerender)
}

// 구글 폼도 함께 닫아야 하므로, 닫지 못하면 취소로 표시하지 않는다
const cancel = async ({ store, sync, rerender }, survey) => {
  const yes = await confirmDialog(`${survey.title}를 취소할까요? 응답을 더 받지 않습니다. 기록과 구글 폼은 지우지 않습니다.`, '설문 취소')
  if (!yes) return
  const result = await whileBusy(survey, rerender, () => sync.setSurveyOpen(survey.formId, false))
  if (result.ok) runAction(store, (s, ctx) => cancelSurvey(s, survey.id, ctx), '설문을 취소했습니다.')
  redraw(rerender)
}

const rowActions = (context, survey) => {
  if (survey.cancelled) return ''
  const disabled = Boolean(view.get().busy)
  return h('div', { class: 'row-actions' },
    button('링크 복사', () => copyLink(survey), 'btn-small'),
    button('QR 보기', () => { showShare(survey.id); context.rerender() }, 'btn-small'),
    button(view.get().busy === survey.id ? '기다리는 중…' : '결과 가져오기', () => loadResult(context, survey), 'btn-small', { disabled }),
    survey.closed
      ? button('다시 받기', () => setOpen(context, survey, true), 'btn-small', { disabled })
      : button('마감', () => setOpen(context, survey, false), 'btn-small', { disabled }),
    button('취소', () => cancel(context, survey), 'btn-small', { disabled }))
}

const columns = (context) => [
  { label: '설문', class: 'survey-title', render: (s) => h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.title) },
  { label: '마감일', render: (s) => h('span', { class: 'nowrap' }, s.dueDate) },
  { label: '상태', render: (s) => badge(surveyStatus(s, context.today), TONE[surveyStatus(s, context.today)]) },
  { label: '', render: (s) => rowActions(context, s) },
]

const POINTS = [5, 4, 3, 2, 1]
const scaleTable = (scales) => table([
  { label: '문항', render: (q) => q.text },
  { label: '평균', class: 'num', render: (q) => h('strong', {}, q.average === null ? '-' : q.average.toFixed(1)) },
  ...POINTS.map((point) => ({ label: `${point}점`, class: 'num', render: (q) => `${q.counts[point - q.low] ?? 0}명` })),
], scales)

const opinions = (texts) => h('div', { class: 'survey-opinions' }, texts.map((q) => h('section', { 'aria-label': q.text },
  h('h3', {}, `${q.text} (${q.total}개)`),
  q.answers.length ? h('ul', {}, q.answers.map((answer) => h('li', {}, answer))) : h('p', { class: 'muted' }, '적은 사람이 없습니다.'))))

const resultPanel = (survey, result) => {
  const { hidden, scales, texts } = resultView(result)
  const link = h('a', { href: survey.editUrl, target: '_blank', rel: 'noopener noreferrer' }, '구글 폼에서 보기')
  return h('section', { class: 'panel', 'aria-label': '설문 결과' },
    h('div', { class: 'panel-tools' }, h('div', { class: 'title-count' }, h('h2', {}, survey.title), h('span', { class: 'muted' }, `응답 ${result.count}명`)), link),
    hidden
      ? h('p', { class: 'muted' }, `응답이 ${result.minimum}명보다 적으면 누구의 답인지 짐작할 수 있어 점수와 의견을 보여 주지 않습니다.`)
      : [scales.length ? scaleTable(scales) : null, opinions(texts)])
}

export const surveyPanel = (context) => {
  const surveys = surveyList(context.state)
  const { shareId, mailId, pickedId, results } = view.get()
  const picked = surveys.find((s) => s.id === pickedId && !s.cancelled)
  const shared = surveys.find((s) => s.id === shareId && !s.cancelled)
  const mailing = surveys.find((s) => s.id === mailId && !s.cancelled && !s.closed)
  const openShare = (id) => () => { showShare(id); context.rerender() }
  return h('div', { class: 'survey-side' },
    shared ? sharePanel(shared, context.today, { onClose: openShare(''), onMail: () => showMail(context, shared) }) : null,
    mailing ? mailPanel(context, mailing, openShare(mailing.id)) : null,
    section('만든 설문', table(columns(context), surveys, '만든 설문이 없습니다. 왼쪽에서 교육과정을 골라 만들어 주세요.')),
    picked && results[pickedId] ? resultPanel(picked, results[pickedId]) : null)
}
