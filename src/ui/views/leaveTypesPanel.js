import { addLeaveType, isActiveLeaveType, LEAVE_UNITS, updateLeaveType } from '../../domain/leaveTypes.js'
import {
  badge, button, field, input, section, select, table,
} from '../components.js'
import { h, readForm } from '../dom.js'
import { runAction } from '../feedback.js'

const addForm = (store) => {
  const form = h('form', { class: 'inline-form', 'aria-label': '휴가 종류 추가' },
    field('이름', input('name', { required: true, maxlength: 20, placeholder: '예: 출산휴가' })),
    field('단위', select('unit', LEAVE_UNITS, 'day')),
    h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'deductsAnnual' }), '연차에서 차감'),
    h('button', { type: 'submit', class: 'btn btn-small' }, '추가'))
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    runAction(store, (s, ctx) => addLeaveType(s, readForm(form), ctx), '휴가 종류를 추가했습니다.')
  })
  return form
}

const renameForm = (store, type) => {
  const form = h('form', { class: 'inline-form', 'aria-label': `${type.name} 이름 바꾸기` },
    input('name', { value: type.name, required: true, maxlength: 20, 'aria-label': `${type.name} 새 이름` }),
    h('button', { type: 'submit', class: 'btn btn-small' }, '이름 저장'))
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    runAction(store, (s, ctx) => updateLeaveType(s, type.id, readForm(form), ctx), '이름을 바꿨습니다.')
  })
  return form
}

const toggle = (store, type) => {
  const active = isActiveLeaveType(type)
  return button(active ? '사용 중지' : '다시 사용',
    () => runAction(store, (s, ctx) => updateLeaveType(s, type.id, { active: !active }, ctx), '바꿨습니다.'), 'btn-small')
}

export const leaveTypesPanel = (state, store) => section('휴가 종류',
  h('p', { class: 'muted' }, '연차 차감 여부와 단위는 추가한 뒤 바꿀 수 없습니다 (지난 연차 잔여가 달라지지 않도록). 쓰지 않는 종류는 사용 중지하면 입력 목록에서 빠지고, 지난 기록은 그대로 남습니다.'),
  addForm(store),
  table([
    { label: '종류', render: (t) => renameForm(store, t) },
    { label: '연차 차감', render: (t) => (t.deductsAnnual ? '차감' : '') },
    { label: '단위', render: (t) => (t.unit === 'half' ? '0.5일' : '하루') },
    { label: '상태', render: (t) => (isActiveLeaveType(t) ? '사용' : badge('사용 중지', 'muted')) },
    { label: '', render: (t) => toggle(store, t) },
  ], state.leaveTypes))
