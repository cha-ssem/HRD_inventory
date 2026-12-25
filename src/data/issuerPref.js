// 이 PC에서 마지막으로 고른 증명서 발급자(직원 번호). PC마다 쓰는 사람이 다르므로 시트로 보내지 않는다
const KEY = 'hr-web:issuer'

export const createIssuerPref = (backend) => ({
  read: () => {
    try {
      return backend?.getItem(KEY) ?? ''
    } catch {
      return ''
    }
  },
  // 저장하지 못하면 다음에 다시 고르면 되므로 멈추지 않는다
  save: (id) => {
    try {
      backend?.setItem(KEY, id)
      return true
    } catch {
      return false
    }
  },
})
