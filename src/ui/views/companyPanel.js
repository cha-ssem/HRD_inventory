// 설정 → 회사 정보 (증명서에 찍힌다)
import { companyOf, updateCompany } from '../../domain/company.js'
import { field, input, section } from '../components.js'
import { h, readForm } from '../dom.js'
import { runAction } from '../feedback.js'

export const companyPanel = (state, store) => {
  const company = companyOf(state)
  const form = h('form', { class: 'form', 'aria-label': '회사 정보' },
    h('div', { class: 'grid' },
      field('회사명', input('name', { value: company.name, required: true, maxlength: 50 })),
      field('대표자', input('ceo', { value: company.ceo, required: true, maxlength: 30 })),
      field('주소', input('address', { value: company.address, maxlength: 100 })),
      field('전화번호', input('phone', { value: company.phone, maxlength: 20 }))),
    h('div', { class: 'actions' }, h('button', { type: 'submit', class: 'btn btn-primary' }, '저장')))
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    runAction(store, (s, ctx) => updateCompany(s, readForm(form), ctx), '회사 정보를 저장했습니다.')
  })
  return section('회사 정보', h('p', { class: 'muted' }, '증명서에 찍힙니다. 이미 발급한 증명서는 바뀌지 않습니다.'), form)
}
