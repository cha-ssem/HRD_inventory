// 빈 상태와 기본 설정. 연차 규칙은 근로기준법 제60조를 예시 값으로 넣고, 회사 규정에 맞게 설정에서 바꾼다.
export const STATE_VERSION = 1

export const DEFAULT_RANKS = ['사원', '주임', '대리', '과장', '차장', '부장']

export const DEFAULT_LEAVE_TYPES = [
  { id: 'annual', name: '연차', deductsAnnual: true, unit: 'day', active: true },
  { id: 'half-am', name: '오전 반차', deductsAnnual: true, unit: 'half', active: true },
  { id: 'half-pm', name: '오후 반차', deductsAnnual: true, unit: 'half', active: true },
  { id: 'family', name: '경조', deductsAnnual: false, unit: 'day', active: true },
  { id: 'sick', name: '병가', deductsAnnual: false, unit: 'day', active: true },
  { id: 'official', name: '공가', deductsAnnual: false, unit: 'day', active: true },
]

export const DEFAULT_ANNUAL_RULE = { firstYearMonthly: true, base: 15, addEveryYears: 2, max: 25 }

export const createEmptyState = () => ({
  version: STATE_VERSION,
  departments: [],
  ranks: [...DEFAULT_RANKS],
  employees: [],
  courses: [],
  enrollments: [],
  attendance: [],
  leaves: [],
  leaveTypes: DEFAULT_LEAVE_TYPES.map((type) => ({ ...type })),
  competencies: [],
  cycles: [],
  reviews: [],
  issuances: [],
  surveys: [],
  settings: { annualLeaveRule: { ...DEFAULT_ANNUAL_RULE } },
})

// 나중에 생긴 목록이 없는 예전 저장 데이터·백업을 채운다
export const fillNewLists = (state) => (state.issuances && state.surveys ? state : { ...state, issuances: state.issuances ?? [], surveys: state.surveys ?? [] })
