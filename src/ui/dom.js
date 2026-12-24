// 화면 요소를 만드는 도움 함수. innerHTML을 쓰지 않아 입력한 글자가 코드로 실행되지 않는다.
const setAttr = (el, key, value) => {
  if (value === null || value === undefined || value === false) return
  if (key === 'class') el.className = value
  else if (key === 'text') el.textContent = value
  else if (key === 'dataset') Object.entries(value).forEach(([k, v]) => { el.dataset[k] = v })
  else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2).toLowerCase(), value)
  else if (key === 'value') el.value = value
  else if (key === 'checked' || key === 'selected' || key === 'disabled' || key === 'multiple') el[key] = Boolean(value)
  else el.setAttribute(key, value === true ? '' : String(value))
}

export const h = (tag, attrs = {}, ...children) => {
  const el = document.createElement(tag)
  Object.entries(attrs ?? {}).forEach(([key, value]) => setAttr(el, key, value))
  children.flat(Infinity).forEach((child) => {
    if (child === null || child === undefined || child === false) return
    el.append(child instanceof Node ? child : document.createTextNode(String(child)))
  })
  return el
}

export const clear = (el) => {
  el.replaceChildren()
  return el
}

// 폼 값을 객체로. 체크박스는 true/false, 같은 이름의 여러 체크박스(data-multi)는 배열
export const readForm = (form) => {
  const data = Object.fromEntries(new FormData(form).entries())
  const boxes = [...form.querySelectorAll('input[type=checkbox][name]')]
  const singles = boxes.filter((box) => !box.dataset.multi)
  const multis = [...new Set(boxes.filter((box) => box.dataset.multi).map((box) => box.name))]
  return {
    ...data,
    ...Object.fromEntries(singles.map((box) => [box.name, box.checked])),
    ...Object.fromEntries(multis.map((name) => [name, boxes.filter((b) => b.name === name && b.checked).map((b) => b.value)])),
  }
}

export const downloadText = (filename, text, type = 'text/plain;charset=utf-8') => {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = h('a', { href: url, download: filename })
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const readFileText = (file) => file.text()

export const formatNumber = (value) => (Number.isInteger(value) ? String(value) : value.toFixed(1))
