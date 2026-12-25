// 설정 → 회사 정보 (증명서에 찍힌다)
import { companyOf, INDUSTRIES, updateCompany } from '../../domain/company.js'
import { logoOf, updateLogo } from '../../domain/logo.js'
import { button, field, input, section, select } from '../components.js'
import { h, readForm } from '../dom.js'
import { runAction, toast } from '../feedback.js'
import { readLogo } from '../logoImage.js'

const logoRow = (state, store) => {
  const logo = logoOf(state)
  const save = (value, message) => runAction(store, (s, ctx) => updateLogo(s, value, ctx), message)
  const picker = h('input', { type: 'file', accept: 'image/png,image/jpeg', 'aria-label': '로고 그림 고르기' })
  picker.addEventListener('change', async () => {
    const [file] = picker.files
    if (!file) return
    const result = await readLogo(file)
    picker.value = ''
    if (result.ok) save(result.value, '로고를 저장했습니다.')
    else toast(result.error, 'error')
  })
  return h('div', { class: 'logo-row' },
    h('div', { class: 'logo-box' }, logo ? h('img', { src: logo, alt: '회사 로고' }) : h('span', { class: 'muted' }, '로고 없음')),
    h('div', {},
      h('div', { class: 'logo-actions' },
        h('label', { class: 'btn btn-small file-btn' }, logo ? '로고 바꾸기' : '로고 넣기', picker),
        logo ? button('로고 지우기', () => save('', '로고를 지웠습니다.'), 'btn-small') : null),
      h('p', { class: 'muted' }, 'PNG 또는 JPG. 증명서와 보고서에 나옵니다. 직인 그림은 넣지 마세요.')))
}

export const companyPanel = (state, store) => {
  const company = companyOf(state)
  const form = h('form', { class: 'form', 'aria-label': '회사 정보' },
    h('div', { class: 'grid company-grid' },
      field('회사명', input('name', { value: company.name, required: true, maxlength: 50 })),
      field('대표자', input('ceo', { value: company.ceo, required: true, maxlength: 30 })),
      field('업종', select('industry', [['', '선택 안 함'], ...INDUSTRIES], company.industry ?? '')),
      field('주소', input('address', { value: company.address, maxlength: 100 })),
      field('전화번호', input('phone', { value: company.phone, maxlength: 20 }))),
    h('div', { class: 'actions' }, h('button', { type: 'submit', class: 'btn btn-primary' }, '저장')))
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    runAction(store, (s, ctx) => updateCompany(s, readForm(form), ctx), '회사 정보를 저장했습니다.')
  })
  return section('회사 정보', h('p', { class: 'muted' }, '증명서에 찍힙니다. 업종은 찍히지 않고 담당 업무를 제안하는 데만 씁니다.'), form, logoRow(state, store))
}
