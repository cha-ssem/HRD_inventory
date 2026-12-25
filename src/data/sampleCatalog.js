// 샘플용 가상 데이터 목록. 실제 회사·인물과 관계없는 이름만 쓴다.
export const SAMPLE_DEPARTMENTS = [
  { name: '생산', jobs: ['조립', '가공', '포장'] },
  { name: '품질', jobs: ['검사', '품질보증'] },
  { name: '설비', jobs: ['설비보전', '전기'] },
  { name: '구매·자재', jobs: ['구매', '자재관리'] },
  { name: '경영지원', jobs: ['인사', '회계', '총무'] },
]

export const FAMILY_NAMES = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오', '서', '신', '권']
export const GIVEN_NAMES = [
  '하늘', '바다', '구름', '나래', '다온', '라온', '보람', '새봄', '솔빛', '아름', '온유', '이슬', '재민', '지후', '찬별',
  '태오', '하람', '해솔', '가람', '누리', '도담', '로운', '마루', '별하', '빛나', '서진', '시온', '여울', '유건', '은재',
]

export const SAMPLE_COURSES = [
  { title: '직장 내 성희롱 예방교육', category: '법정 의무', method: '온라인', hours: 1, mandatory: true, requiredHours: 1, depts: [] },
  { title: '개인정보보호 교육', category: '법정 의무', method: '온라인', hours: 1, mandatory: true, requiredHours: 1, depts: [] },
  { title: '장애인 인식개선 교육', category: '법정 의무', method: '온라인', hours: 1, mandatory: true, requiredHours: 1, depts: [] },
  { title: '산업안전보건 정기교육 (예시)', category: '법정 의무', method: '사내', hours: 3, mandatory: true, requiredHours: 6, depts: ['생산', '설비'] },
  { title: '품질관리 기초', category: '직무', method: '사내', hours: 8, depts: [] },
  { title: '설비 예방보전 실무', category: '직무', method: '외부', hours: 8, depts: [] },
  { title: '엑셀 데이터 정리', category: '직무', method: '온라인', hours: 4, depts: [] },
  { title: '구매 협상 실무', category: '직무', method: '외부', hours: 6, depts: [] },
  { title: '도면 읽기 기초', category: '직무', method: '사내', hours: 4, depts: [] },
  { title: '지게차 안전운전', category: '안전', method: '사내', hours: 4, depts: [] },
  { title: '화학물질 취급 안전', category: '안전', method: '사내', hours: 2, depts: [] },
  { title: '신임 관리자 과정', category: '리더십', method: '외부', hours: 16, depts: [] },
]

// 교육 기간. week이면 이번 주 월요일부터, 아니면 오늘부터 센 날수
export const SAMPLE_COURSE_PERIODS = {
  '엑셀 데이터 정리': { week: true, start: -7, end: 6 },
  '지게차 안전운전': { week: false, start: -3, end: 14 },
  '품질관리 기초': { week: false, start: 21, end: 22 },
}

export const SAMPLE_COMPETENCIES = [
  { name: '품질 의식', category: '공통', description: '불량을 줄이고 기준을 지키려는 태도', jobs: '' },
  { name: '안전 수칙 준수', category: '공통', description: '작업 전 점검과 보호구 착용', jobs: '' },
  { name: '협업', category: '공통', description: '다른 부서와 정보를 나누고 함께 해결', jobs: '' },
  { name: '설비 이해', category: '직무', description: '설비 구조와 고장 원인 파악', jobs: '설비보전, 전기, 가공' },
  { name: '데이터 활용', category: '직무', description: '기록을 정리하고 숫자로 보고', jobs: '검사, 품질보증, 구매, 자재관리, 인사, 회계, 총무' },
  { name: '팀 운영', category: '리더십', description: '업무 배분과 구성원 육성 (과장 이상)', jobs: '' },
]

export const ATTENDANCE_SAMPLE_TYPES = ['지각', '지각', '조퇴', '출장', '출장', '교육', '결근']

// 앞으로의 휴가: [몇 주 뒤, 월요일부터 며칠째(0~4), 며칠 동안, 직원 순번]
export const SAMPLE_UPCOMING_LEAVES = [
  [1, 1, 1, 4], [1, 3, 2, 11],
  [2, 0, 3, 3], [2, 1, 1, 6], [2, 2, 2, 10], [2, 4, 1, 14], [2, 4, 1, 18],
  [3, 2, 1, 5], [5, 0, 5, 8], [5, 3, 1, 15], [6, 4, 1, 12],
]

// 교육과정이 키우는 역량. 「협업」은 일부러 비워 「맞는 과정 없음」을 보여 준다
export const SAMPLE_COURSE_COMPETENCIES = {
  '품질관리 기초': ['품질 의식'],
  '설비 예방보전 실무': ['설비 이해'],
  '엑셀 데이터 정리': ['데이터 활용'],
  '도면 읽기 기초': ['설비 이해'],
  '지게차 안전운전': ['안전 수칙 준수'],
  '화학물질 취급 안전': ['안전 수칙 준수'],
  '신임 관리자 과정': ['팀 운영'],
}
