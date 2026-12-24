import { h } from './dom.js'

export const pageHeader = (title, description, ...actions) =>
  h('div', { class: 'page-head' },
    h('div', {}, h('h1', {}, title), description ? h('p', { class: 'muted' }, description) : null),
    actions.length ? h('div', { class: 'actions' }, actions) : null)

export const section = (title, ...children) => h('section', { class: 'panel' }, title ? h('h2', {}, title) : null, children)

export const statCard = (label, value, href, tone = '') =>
  h('a', { class: `stat ${tone}`, href }, h('span', { class: 'stat-label' }, label), h('strong', { class: 'stat-value' }, value))

export const field = (label, control, hint) =>
  h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), control, hint ? h('span', { class: 'hint' }, hint) : null)

export const input = (name, attrs = {}) => h('input', { name, ...attrs })

export const select = (name, options, value = '', attrs = {}) =>
  h('select', { name, ...attrs },
    options.map((opt) => {
      const [optValue, optLabel] = Array.isArray(opt) ? opt : [opt, opt]
      return h('option', { value: optValue, selected: String(optValue) === String(value) }, optLabel)
    }))

export const table = (columns, rows, emptyMessage = '기록이 없습니다.') =>
  h('div', { class: 'table-wrap' },
    h('table', {},
      h('thead', {}, h('tr', {}, columns.map((col) => h('th', { class: col.class ?? '' }, col.label)))),
      h('tbody', {},
        rows.length === 0
          ? h('tr', {}, h('td', { colspan: columns.length, class: 'empty' }, emptyMessage))
          : rows.map((row) => h('tr', { class: row._class ?? '' }, columns.map((col) => h('td', { class: col.class ?? '' }, col.render(row))))))))

export const badge = (text, tone = '') => h('span', { class: `badge ${tone}` }, text)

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
