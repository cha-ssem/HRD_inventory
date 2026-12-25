// CMP-04: 확정한 회차의 점수는 바로 고치지 않고, 사유와 함께 수정본(새 버전)을 남긴다.
import { reviseScore } from '../../domain/reviews.js'
import { field, input, select } from '../components.js'
import { h, readForm } from '../dom.js'
import { confirmDialog, runAction } from '../feedback.js'

export const revisionForm = (state, store, cycle, emp) => {
  const scored = state.reviews
    .filter((r) => r.cycleId === cycle.id && r.employeeId === emp.id)
    .map((r) => ({ review: r, comp: state.competencies.find((c) => c.id === r.competencyId) }))
    .filter(({ comp }) => comp)
  if (scored.length === 0) return h('p', { class: 'muted' }, '이 회차에 이 직원의 점수가 없어 수정본을 남길 수 없습니다.')
  const maxScale = Math.max(...scored.map(({ comp }) => comp.scaleMax))
  const form = h('form', { class: 'form revision', 'aria-label': '확정 후 수정본', 'data-draft': `${cycle.id}:${emp.id}` },
    h('h3', {}, '확정 후 수정본 남기기'),
    h('p', { class: 'muted' }, '원래 점수는 지우지 않고 이전 버전으로 남습니다. 수정 사유는 꼭 적어 주세요.'),
    h('div', { class: 'grid' },
      field('역량', select('competencyId', scored.map(({ review, comp }) => [comp.id, `${comp.name} (현재 ${review.score}점, v${review.version})`]))),
      field('새 점수', select('score', [['', '선택'], ...Array.from({ length: maxScale }, (_, i) => String(i + 1))], '', { required: true })),
      field('의견', input('comment', { maxlength: 200 })),
      field('수정 사유', input('reason', { required: true, maxlength: 200, placeholder: '예: 이의 신청 검토 결과 반영' }))),
    h('div', { class: 'actions' }, h('button', { type: 'submit', class: 'btn btn-primary' }, '수정본 남기기')))
  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const data = readForm(form)
    if (!(await confirmDialog('확정된 회차에 수정본을 남길까요? 원래 점수는 이전 버전으로 보관됩니다.', '수정본 남기기'))) return
    runAction(store, (s, ctx) => reviseScore(s, { ...data, cycleId: cycle.id, employeeId: emp.id }, ctx), '수정본을 남겼습니다.')
  })
  return form
}
