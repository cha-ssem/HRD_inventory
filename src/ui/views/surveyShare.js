// 직원에게 보낼 응답 주소와 QR 코드. 폼을 만든 직후와 목록의 [QR 보기]에서 연다
import { surveyStatus } from '../../domain/surveys.js'
import { button } from '../components.js'
import { h } from '../dom.js'
import { toast } from '../feedback.js'
import { downloadQr, qrImage } from '../qrImage.js'

export const copyLink = async (survey) => {
  try {
    await navigator.clipboard.writeText(survey.url)
    toast('응답 링크를 복사했습니다. 메신저에 붙여 넣어 보내세요.')
  } catch {
    toast('복사하지 못했습니다. 제목을 눌러 열린 화면의 주소를 복사해 주세요.', 'error')
  }
}

// 교육장 화면에 띄우는 큰 QR
const openLarge = (survey) => {
  const dialog = h('dialog', { class: 'dialog qr-dialog', 'aria-label': 'QR 코드 크게 보기' },
    h('h2', {}, survey.title), qrImage(survey.url, '응답 화면 QR 코드'),
    h('p', {}, '휴대폰 카메라로 비추면 설문이 열립니다.'),
    button('닫기', () => dialog.close()))
  dialog.addEventListener('close', () => dialog.remove())
  document.body.append(dialog)
  dialog.showModal()
}

const fileName = (survey) => `${survey.title.replace(/[\\/:*?"<>|]/g, ' ').trim()} QR.png`

export const sharePanel = (survey, today, { onClose, onMail }) => {
  const status = surveyStatus(survey, today)
  return h('section', { class: 'panel survey-share', 'aria-label': '응답 링크' },
    qrImage(survey.url, '응답 화면 QR 코드'),
    h('div', { class: 'survey-share-body' },
      h('div', { class: 'panel-tools' }, h('h2', {}, survey.title), button('닫기', onClose, 'btn-small')),
      h('p', { class: 'muted' }, '직원에게 이 주소를 보내거나 QR 코드를 보여 주세요.'),
      h('input', { class: 'survey-url', readonly: true, value: survey.url, 'aria-label': '응답 주소', onFocus: (event) => event.target.select() }),
      survey.closed ? h('p', { class: 'warn-text' }, '응답을 마감한 설문입니다. 받으려면 아래 목록에서 [다시 받기]를 누르세요.') : null,
      status === '마감일 지남' ? h('p', { class: 'warn-text' }, '마감일이 지났지만 아직 응답을 받고 있습니다.') : null,
      h('div', { class: 'row-actions' }, button('링크 복사', () => copyLink(survey), 'btn-small btn-primary'),
        button('QR 크게 보기', () => openLarge(survey), 'btn-small'), button('QR 그림 저장', () => downloadQr(survey.url, fileName(survey)), 'btn-small'),
        status === '응답 받는 중' ? button('메일 보내기', onMail, 'btn-small') : null)))
}
