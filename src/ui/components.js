import { h } from './dom.js'

export const pageHeader = (title, description, ...actions) =>
  h('div', { class: 'page-head' },
    h('div', {}, h('h1', {}, title), description ? h('p', { class: 'muted' }, description) : null),
    actions.length ? h('div', { class: 'actions' }, actions) : null)

export const section = (title, ...children) => h('section', { class: 'panel' }, title ? h('h2', {}, title) : null, children)

// note: 값 옆에 작게 붙이는 견줄 값 (예: 전체 82%)
export const statCard = (label, value, href, tone = '', note = '') => {
  const number = h('strong', { class: 'stat-value' }, value)
  return h('a', { class: `stat ${tone}`, href }, h('span', { class: 'stat-label' }, label),
    note ? h('span', { class: 'stat-row' }, number, h('span', { class: 'stat-note' }, note)) : number)
}

export const field = (label, control, hint) =>
  h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), control, hint ? h('span', { class: 'hint' }, hint) : null)

// 이름과 칸을 한 줄에 놓는다
export const inlineField = (label, control) => h('label', { class: 'inline-field' }, label, control)

export const input = (name, attrs = {}) => h('input', { name, ...attrs })

export const select = (name, options, value = '', attrs = {}) =>
  h('select', { name, ...attrs },
    options.map((opt) => {
      const [optValue, optLabel] = Array.isArray(opt) ? opt : [opt, opt]
      return h('option', { value: optValue, selected: String(optValue) === String(value) }, optLabel)
    }))

// 날짜·사번처럼 짧은 글은 휴대폰에서도 한 줄로, 긴 글은 읽을 만한 너비로 보여 준다
const SHORT_TEXT = 25
const cellClass = (col, content) => {
  if (typeof content !== 'string' || !content) return col.class ?? ''
  return `${col.class ?? ''} ${content.length <= SHORT_TEXT ? 'short' : 'long'}`.trim()
}

const cell = (col, row) => {
  const content = col.render(row)
  return h('td', { class: cellClass(col, content) }, content)
}

export const table = (columns, rows, emptyMessage = '기록이 없습니다.') =>
  h('div', { class: 'table-wrap' },
    h('table', {},
      h('thead', {}, h('tr', {}, columns.map((col) => h('th', { class: col.class ?? '' }, col.label)))),
      h('tbody', {},
        rows.length === 0
          ? h('tr', {}, h('td', { colspan: columns.length, class: 'empty' }, emptyMessage))
          : rows.map((row) => h('tr', { class: row._class ?? '' }, columns.map((col) => cell(col, row)))))))

export const badge = (text, tone = '') => h('span', { class: `badge ${tone}` }, text)

// 직원 상태 표시 색
export const STATUS_TONE = { 재직: 'ok', 휴직: 'warn', 퇴사: 'muted' }

export const button = (label, onClick, tone = '', attrs = {}) => h('button', { type: 'button', class: `btn ${tone}`, onClick, ...attrs }, label)

export const tabs = (items, current, onSelect) =>
  h('div', { class: 'tabs', role: 'tablist' },
    items.map(([key, label]) => h('button', {
      type: 'button', role: 'tab', class: `tab ${key === current ? 'active' : ''}`, 'aria-selected': key === current ? 'true' : 'false', onClick: () => onSelect(key),
    }, label)))

// 화면별로 잠깐 기억할 값(필터, 탭). 새 객체로 바꿔 끼운다
export const createViewState = (initial) => {
  const box = { value: initial }
  return { get: () => box.value, set: (patch) => { box.value = { ...box.value, ...patch } } }
}
