// 가짜 구글 폼: 문항, 게시, 응답. respond(답 목록)으로 응답을 넣는다
const TYPES = { SCALE: 'SCALE', PARAGRAPH_TEXT: 'PARAGRAPH_TEXT' }

const createItem = (id, type) => {
  const item = { id, type, title: '', required: false, low: 1, high: 5 }
  const api = {
    getId: () => id, getType: () => type, getTitle: () => item.title, asScaleItem: () => api,
    getLowerBound: () => item.low, getUpperBound: () => item.high,
    setTitle: (v) => { item.title = v; return api }, setRequired: (v) => { item.required = v; return api },
    setBounds: (low, high) => { Object.assign(item, { low, high }); return api }, setLabels: () => api,
  }
  return Object.assign(item, { api })
}

const createForm = (id, title, published) => {
  const form = { id, title, description: '', published, accepting: published, collectEmail: null, items: [], responses: [] }
  const add = (type) => {
    const item = createItem(form.items.length + 1, type)
    form.items.push(item)
    return item.api
  }
  const set = (key) => (value) => { form[key] = value; return form.api }
  form.api = {
    getId: () => id, getPublishedUrl: () => `https://docs.google.com/forms/d/e/${id}/viewform`, getEditUrl: () => `https://docs.google.com/forms/d/${id}/edit`,
    setDescription: set('description'), setCollectEmail: set('collectEmail'), setAllowResponseEdits: set('edits'), setShowLinkToRespondAgain: set('again'), setConfirmationMessage: set('thanks'),
    setPublished: (v) => { Object.assign(form, { published: v, accepting: v }); return form.api },
    setAcceptingResponses: (v) => {
      if (v && !form.published) throw new Error('게시하지 않은 폼입니다.')
      return set('accepting')(v)
    },
    isAcceptingResponses: () => form.accepting,
    addScaleItem: () => add(TYPES.SCALE), addParagraphTextItem: () => add(TYPES.PARAGRAPH_TEXT),
    getItems: () => form.items.map((i) => i.api), getResponses: () => form.responses,
  }
  // 실제처럼 글 문항은 비워도 빈 글자로 오고, 점수 문항은 비우면 빠진다
  form.respond = (values) => form.responses.push({
    getItemResponses: () => form.items.map((item, i) => ({ item, value: values[i] ?? '' })).filter(({ item, value }) => item.type !== TYPES.SCALE || value !== '')
      .map(({ item, value }) => ({ getItem: () => item.api, getResponse: () => value })),
  })
  return form
}

// error: 권한 오류 등을 흉내 낼 문구
export const createFormApp = (error = '') => {
  const forms = {}
  const guard = () => { if (error) throw new Error(error) }
  const FormApp = {
    ItemType: TYPES,
    create: (title, published) => {
      guard()
      const id = `form-${String(Object.keys(forms).length + 1).padStart(10, '0')}`
      forms[id] = createForm(id, title, published === true)
      return forms[id].api
    },
    openById: (id) => { guard(); return forms[id].api },
  }
  return { forms, FormApp }
}
