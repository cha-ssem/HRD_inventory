// 글자를 쳐서 직원을 찾는 칸. 찾은 직원을 누르거나 위아래 화살표·Enter로 고르고, Esc로 닫는다
import { employeeLabel, findEmployees } from '../domain/employeeSearch.js'
import { input } from './components.js'
import { h } from './dom.js'

const LIST_ID = 'employee-options'
const optionId = (index) => `${LIST_ID}-${index}`

export const employeeSearchBox = ({ state, onPick }) => {
  const box = { found: [], active: -1 }
  const list = h('ul', { class: 'picker-list', id: LIST_ID, role: 'listbox', 'aria-label': '찾은 직원', hidden: true })
  const search = input('employeeSearch', {
    type: 'search', placeholder: '이름·사번·부서', autocomplete: 'off',
    role: 'combobox', 'aria-label': '직원 검색', 'aria-controls': LIST_ID, 'aria-expanded': 'false', 'aria-autocomplete': 'list',
  })

  const close = () => {
    list.hidden = true
    search.setAttribute('aria-expanded', 'false')
    search.removeAttribute('aria-activedescendant')
  }
  const pick = (emp) => {
    close()
    search.value = ''
    onPick(emp.id)
  }
  const mark = (index) => {
    box.active = index
    const options = [...list.querySelectorAll('[role=option]')]
    options.forEach((el, i) => el.setAttribute('aria-selected', String(i === index)))
    options[index]?.scrollIntoView({ block: 'nearest' })
    if (options[index]) search.setAttribute('aria-activedescendant', optionId(index))
    else search.removeAttribute('aria-activedescendant')
  }
  // 전체 목록은 옆의 직원 칸에 있으므로 글자를 쳤을 때만 연다
  const update = () => {
    if (!search.value.trim()) return close()
    box.found = findEmployees(state, search.value)
    list.replaceChildren(...(box.found.length
      ? box.found.map((emp, i) => h('li', { id: optionId(i), role: 'option', onClick: () => pick(emp) }, employeeLabel(state, emp)))
      : [h('li', { class: 'picker-empty' }, '맞는 직원이 없습니다.')]))
    list.hidden = false
    search.setAttribute('aria-expanded', 'true')
    // 첫 번째를 골라 두어 Enter로 바로 고른다
    return mark(0)
  }
  const move = (step) => {
    if (list.hidden) return update()
    return box.found.length ? mark((box.active + step + box.found.length) % box.found.length) : undefined
  }
  const onKey = (event) => {
    // 한글을 조합하는 중의 Enter는 글자를 끝내는 것이라 고르지 않는다
    if (event.isComposing) return
    const actions = { ArrowDown: () => move(1), ArrowUp: () => move(-1), Enter: () => !list.hidden && box.found[box.active] && pick(box.found[box.active]), Escape: close }
    if (!actions[event.key]) return
    event.preventDefault()
    actions[event.key]()
  }

  search.addEventListener('focus', update)
  search.addEventListener('input', update)
  search.addEventListener('keydown', onKey)
  search.addEventListener('blur', close)
  // 목록을 누르는 동안 칸이 닫히지 않게 한다
  list.addEventListener('mousedown', (event) => event.preventDefault())
  return { search, list }
}
