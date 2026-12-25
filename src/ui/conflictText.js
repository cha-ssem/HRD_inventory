// 겹친 기록을 사람이 읽을 수 있게 바꾼다 (Step 2-3): 표 이름, 기록 제목, 항목 이름, 값
export const TABLE_LABELS = {
  employees: '직원', departments: '부서', courses: '교육과정', enrollments: '수강', attendance: '근태', leaves: '휴가',
  leaveTypes: '휴가 종류', competencies: '역량', cycles: '평가 회차', reviews: '평가', issuances: '증명서 발급', surveys: '교육 설문', settings: '설정',
}

const FIELD_LABELS = {
  empNo: '사번', name: '이름', deptId: '부서', rank: '직급', job: '직무', hireDate: '입사일', employmentType: '고용 형태', companyEmail: '회사메일', personalEmail: '개인메일',
  status: '상태', leaveDate: '퇴사일', active: '사용', title: '과정명', category: '분류', method: '방식', hours: '시간',
  mandatory: '의무교육', requiredHours: '연간 필요 시간', targetDeptIds: '대상 부서', competencyIds: '키우는 역량', employeeId: '직원', courseId: '교육과정',
  date: '날짜', completed: '이수', note: '메모', cancelled: '취소', type: '종류', leaveTypeId: '휴가 종류', startDate: '시작일',
  endDate: '종료일', days: '일수', unit: '단위', deductsAnnual: '연차 차감', scaleMax: '평가 척도', cycleId: '평가 회차',
  competencyId: '역량', score: '점수', comment: '의견', ranks: '직급 목록', annualLeaveRule: '연차 규칙', company: '회사 정보', logo: '회사 로고', surveyQuestions: '설문 기본 문항',
  number: '발급 번호', issuedOn: '발급일', purpose: '용도', submitTo: '제출처', content: '증명서 내용', dueDate: '마감일', closed: '마감', questions: '문항', url: '응답 주소', editUrl: '폼 주소', formId: '폼 번호', sentTo: '메일 보낸 사람',
}

export const fieldLabel = (field) => FIELD_LABELS[field] ?? field

const nameIn = (list, id, key = 'name') => list.find((r) => r.id === id)?.[key] ?? '(찾을 수 없음)'

const employeeName = (state, id) => {
  const emp = state.employees.find((e) => e.id === id)
  return emp ? `${emp.name}(${emp.empNo})` : '(찾을 수 없음)'
}

const ruleText = (rule) =>
  `기본 ${rule.base}일, ${rule.addEveryYears}년마다 1일 가산, 최대 ${rule.max}일${rule.firstYearMonthly ? ', 1년 미만 월 1일' : ''}`

const REFERENCES = {
  deptId: (state, v) => nameIn(state.departments, v),
  targetDeptIds: (state, v) => (v.length ? v.map((id) => nameIn(state.departments, id)).join(', ') : '전체'),
  competencyIds: (state, v) => v.map((id) => nameIn(state.competencies, id)).join(', ') || '(없음)',
  employeeId: employeeName,
  courseId: (state, v) => nameIn(state.courses, v, 'title'),
  leaveTypeId: (state, v) => nameIn(state.leaveTypes, v),
  cycleId: (state, v) => nameIn(state.cycles, v),
  competencyId: (state, v) => nameIn(state.competencies, v),
  ranks: (state, v) => v.join(', '),
  annualLeaveRule: (state, v) => ruleText(v),
  logo: () => '(그림)',
  sentTo: (state, v) => `${v.length}명`,
  surveyQuestions: (state, v) => v.map((q) => q.text).join(', ') || '(처음 문항)',
  company: (state, v) => [v.name, v.ceo, v.address, v.phone, v.industry].filter(Boolean).join(' · '),
}

export const valueText = (state, field, value) => {
  if (value === undefined || value === null || value === '') return '(없음)'
  if (typeof value === 'boolean') return value ? '예' : '아니오'
  if (REFERENCES[field]) return REFERENCES[field](state, value)
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}

const TITLES = {
  employees: (s, r) => `${r.empNo} ${r.name}`,
  courses: (s, r) => r.title,
  enrollments: (s, r) => `${employeeName(s, r.employeeId)} · ${nameIn(s.courses, r.courseId, 'title')} · ${r.date}`,
  attendance: (s, r) => `${employeeName(s, r.employeeId)} · ${r.date}`,
  leaves: (s, r) => `${employeeName(s, r.employeeId)} · ${r.startDate}~${r.endDate}`,
  reviews: (s, r) => `${employeeName(s, r.employeeId)} · ${nameIn(s.competencies, r.competencyId)}`,
  issuances: (s, r) => `제${r.number}호 ${r.type} · ${r.content.name}`,
  surveys: (s, r) => r.title,
  settings: () => '직급·연차 규칙·회사 정보',
}

export const recordTitle = (state, table, record) => (TITLES[table] ?? ((s, r) => r.name ?? r.id))(state, record)
