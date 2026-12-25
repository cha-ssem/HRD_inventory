// 증명서 문서 모양과, 저장하지 않고 인쇄에만 쓰는 생년월일·주소 칸
import { documentRows, koreanDate, statementOf } from '../../domain/issueDocument.js'
import { button, createViewState, field, input } from '../components.js'
import { h } from '../dom.js'
import { printDoc } from './reportParts.js'

export const NO_EXTRAS = { birth: '', address: '' }

// 화면에서는 A4 한 장이 다 보이게 줄여 보여 준다. 크게 보기는 실제 크기에 가깝다
const size = createViewState({ large: false })
const sizeLabel = () => (size.get().large ? '한 장 보기' : '크게 보기')

export const sizeButton = () => button(sizeLabel(), (event) => {
  size.set({ large: !size.get().large })
  event.target.textContent = sizeLabel()
  document.querySelector('.issue-doc')?.classList.toggle('issue-large', size.get().large)
}, 'issue-size')

// logo는 발급 기록에 남기지 않고 지금 설정의 것을 쓴다
export const issueDoc = (record, extras, logo) => {
  const { company } = record.content
  return h('article', { class: `doc issue-doc ${size.get().large ? 'issue-large' : ''}`, 'aria-label': '증명서' },
    h('p', { class: 'issue-number' }, record.number ? `제${record.number}호` : '미리보기 (번호는 발급할 때 붙습니다)'),
    logo ? h('img', { class: 'issue-logo', src: logo, alt: '' }) : null,
    h('h2', {}, record.type),
    h('table', { class: 'doc-table' }, h('tbody', {}, documentRows(record, extras).map(([label, value]) =>
      h('tr', {}, h('th', { scope: 'row' }, label), h('td', {}, value))))),
    h('p', { class: 'issue-statement' }, statementOf(record)),
    h('p', { class: 'issue-date' }, koreanDate(record.issuedOn)),
    h('div', { class: 'issue-company' },
      h('strong', {}, company.name || '(회사명)'),
      company.address ? h('span', {}, company.address) : null,
      company.phone ? h('span', {}, `전화 ${company.phone}`) : null,
      h('span', { class: 'issue-ceo' }, `대표자 ${company.ceo || '(이름)'}`, h('span', { class: 'issue-seal' }, '(직인)'))))
}

export const extraFields = (extras, onChange) => h('fieldset', { class: 'issue-extras' },
  h('legend', {}, '필요할 때만 (저장하지 않음)'),
  field('생년월일', input('birth', { type: 'date', value: extras.birth, onInput: (event) => onChange({ birth: event.target.value }) })),
  field('주소', input('address', { value: extras.address, maxlength: 100, autocomplete: 'off', onInput: (event) => onChange({ address: event.target.value }) })))

// PDF로 저장할 때 파일 이름이 된다
export const printIssue = (record) => printDoc(`${record.type}_${record.content.name}_${record.number}`)
