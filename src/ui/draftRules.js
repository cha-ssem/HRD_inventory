// 화면을 다시 그릴 때 어떤 입력을 지킬지 정하는 규칙 (화면 요소를 모르는 순수 함수)
// 칸: { form, key, name, value, base(그 칸의 처음 값), keep(저장한 뒤에도 남길 칸 이름) }
export const pickDrafts = (controls, savedForm) => controls.filter(({ form, name, value, base, keep }) =>
  base !== undefined && value !== base && (form !== savedForm || keep.includes(name)))

// 내가 고치던 칸의 저장된 값이 다른 PC나 탭에서 바뀌었는지
export const overwrittenElsewhere = (draft, nextBase) => nextBase !== draft.base && nextBase !== draft.value
