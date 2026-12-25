import { EDITABLE_STATUSES, EMPLOYMENT_TYPES } from '../../domain/employees.js'
import { field, input, select } from '../components.js'
import { h } from '../dom.js'

// 등록·수정에 같이 쓰는 직원 입력 칸
export const employeeFields = (state, emp = {}, { withStatus = false } = {}) => {
  const depts = state.departments.filter((d) => d.active || d.id === emp.deptId).map((d) => [d.id, d.name])
  return h('div', { class: 'grid' },
    field('사번', input('empNo', { value: emp.empNo ?? '', required: true, maxlength: 20, placeholder: '예: HR-1031' })),
    field('이름', input('name', { value: emp.name ?? '', required: true, maxlength: 30 })),
    field('부서', select('deptId', [['', '선택'], ...depts], emp.deptId ?? '', { required: true })),
    field('직급', select('rank', [['', '선택'], ...state.ranks], emp.rank ?? '', { required: true })),
    field('직무', input('job', { value: emp.job ?? '', maxlength: 30, placeholder: '예: 조립' })),
    field('입사일', input('hireDate', { type: 'date', value: emp.hireDate ?? '', required: true })),
    field('고용 형태', select('employmentType', EMPLOYMENT_TYPES, emp.employmentType ?? '정규직')),
    field('회사메일', input('companyEmail', { type: 'email', value: emp.companyEmail ?? '', required: emp.status !== '퇴사', maxlength: 100, placeholder: 'name@example.com' })),
    field('개인메일 (선택)', input('personalEmail', { type: 'email', value: emp.personalEmail ?? '', maxlength: 100 })),
    withStatus && emp.status !== '퇴사' ? field('상태', select('status', EDITABLE_STATUSES, emp.status)) : null)
}
