// 보고서 (Step 5): 법정 의무교육 대장, 월간 인사 보고서
import { addDays, monthOf, yearOf } from '../../domain/dates.js'
import { mandatoryStatus } from '../../domain/mandatory.js'
import { ledgerCsv, mandatoryLedger } from '../../domain/mandatoryLedger.js'
import { monthlyReport, monthlyReportCsv } from '../../domain/monthlyReport.js'
import { departmentName } from '../../domain/organization.js'
import { createViewState, field, pageHeader, section, select, tabs } from '../components.js'
import { formatNumber, h } from '../dom.js'
import { docActions, docHeader, docStats, docTable, rateText } from './reportParts.js'

const TABS = [['ledger', '의무교육 대장'], ['monthly', '월간 인사 보고서']]
const YEARS_BACK = 3
const MONTHS_BACK = 24
// 특이사항은 저장하지 않고, 화면이 다시 그려져도 남도록 잠시 기억만 한다
const view = createViewState({ year: 0, courseId: '', month: '', memo: '' })

const ledgerDoc = (state, ledger, today) => {
  const { course, year, rows, summary } = ledger
  const depts = course.targetDeptIds.length ? course.targetDeptIds.map((id) => departmentName(state, id)).join(', ') : '전체'
  return h('article', { class: 'doc doc-ledger', 'aria-label': '법정 의무교육 대장' },
    docHeader(`${year}년 법정 의무교육 대장: ${course.title}`, [`연간 필요 시간 ${formatNumber(course.requiredHours)}시간`, `대상 부서 ${depts}`, `작성일 ${today}`]),
    docStats([['targets', '대상', `${summary.targets}명`], ['done', '이수', `${summary.done}명`], ['incomplete', '미이수', `${summary.incomplete}명`], ['rate', '이수율', rateText(summary.rate)]]),
    docTable('명단', ['번호', '부서', '사번', '이름', '직급', '교육일', '이수 시간', '이수 여부', '서명', '비고'], rows.map((row, i) => [
      i + 1, departmentName(state, row.employee.deptId), row.employee.empNo, row.employee.name, row.employee.rank,
      row.dates.join(', '), row.hours || '', row.done ? '이수' : '미이수', '', row.note,
    ])),
    h('p', { class: 'doc-note' }, '비고가 「퇴사」·「대상 외」인 사람은 이수율에 넣지 않았습니다. 부서와 직급은 작성일 기준입니다.'))
}

const ledgerPanel = ({ state, today, rerender }) => {
  const year = view.get().year || yearOf(today)
  const courses = mandatoryStatus(state, year).map(({ course }) => course)
  if (!courses.length) return section('의무교육 대장', h('p', { class: 'muted' }, '법정 의무교육으로 표시한 과정이 없습니다. 교육과정에서 「법정 의무교육」을 체크해 주세요.'))
  const course = courses.find((c) => c.id === view.get().courseId) ?? courses[0]
  const change = (patch) => { view.set(patch); rerender() }
  const years = Array.from({ length: YEARS_BACK + 1 }, (_, i) => yearOf(today) - i)
  return [
    h('div', { class: 'filters no-print' },
      field('연도', select('year', years, year, { onChange: (event) => change({ year: Number(event.target.value) }) })),
      field('과정', select('courseId', courses.map((c) => [c.id, c.title]), course.id, { onChange: (event) => change({ courseId: event.target.value }) })),
      docActions(`의무교육_대장_${year}_${course.title}`, () => ledgerCsv(state, year, course.id))),
    ledgerDoc(state, mandatoryLedger(state, year, course.id), today),
  ]
}

const signed = (n) => (n > 0 ? `+${n}` : String(n))

const peopleTable = (state, label, people, key) => docTable(label, ['날짜', '부서', '이름', '직급'],
  people.map((e) => [e[key], departmentName(state, e.deptId), e.name, e.rank]))

const memoField = () => {
  // 입력칸은 길이가 고정이라 인쇄하면 긴 글이 잘린다. 인쇄할 때는 같은 글을 담은 이 칸을 대신 찍는다
  const printed = h('div', { class: 'doc-memo-print', 'aria-hidden': 'true' }, view.get().memo)
  const box = h('textarea', {
    class: 'doc-memo', rows: 3, 'aria-label': '특이사항', value: view.get().memo, placeholder: '인쇄 전에 적습니다. 저장되지 않습니다.',
    onInput: (event) => { view.set({ memo: event.target.value }); printed.textContent = event.target.value },
  })
  return [box, printed]
}

const block = (title, ...children) => h('section', { class: 'doc-block' }, h('h3', {}, title), children)

const monthlyDoc = (state, r, today) => {
  const [year, month] = r.month.split('-').map(Number)
  const { headcount, training } = r
  return h('article', { class: 'doc doc-monthly', 'aria-label': '월간 인사 보고서' },
    docHeader(`${year}년 ${month}월 인사 보고서`, [r.partial ? `${r.asOf} 현재` : `월말(${r.asOf}) 기준`, `작성일 ${today}`]),
    block('1. 인원',
      docStats([['total', '재직 인원', `${headcount.total}명`], ['change', '전월 대비', `${signed(headcount.change)}명`], ['joined', '입사', `${r.joined.length}명`], ['left', '퇴사', `${r.left.length}명`]]),
      h('div', { class: 'doc-cols' },
        docTable('부서별 인원', ['부서', '인원'], headcount.byDept.map((d) => [d.name, d.count])),
        docTable('고용 형태별 인원', ['고용 형태', '인원'], headcount.byType.map((d) => [d.name, d.count])))),
    block('2. 입사·퇴사', h('div', { class: 'doc-cols' },
      h('div', {}, h('h4', {}, '입사'), peopleTable(state, '입사자', r.joined, 'hireDate')),
      h('div', {}, h('h4', {}, '퇴사'), peopleTable(state, '퇴사자', r.left, 'leaveDate')))),
    block('3. 교육',
      docStats([['records', '교육 건수', `${training.records}건`], ['people', '교육 인원', `${training.people}명`], ['hours', '교육 시간', `${formatNumber(training.hours)}시간`]]),
      h('div', { class: 'doc-cols' },
        docTable('과정별 이수', ['이달 과정', '인원', '시간'], training.byCourse.map((c) => [c.title, c.people, c.hours])),
        docTable('의무교육 이수율', [`${year}년 의무교육`, '이수/대상', '이수율'], training.mandatory.map((c) => [c.title, `${c.done}/${c.targets}`, rateText(c.rate)])))),
    block('4. 근태·휴가', h('div', { class: 'doc-cols' },
      docTable('근태', ['부서', '지각', '조퇴', '결근'], r.attendance.map((d) => [d.name, d.late, d.early, d.absent])),
      docTable('휴가', ['휴가 종류', '사용 일수'], r.leaves.map((l) => [l.name, l.days])))),
    block('5. 특이사항', memoField()),
    h('p', { class: 'doc-note' }, '부서와 직급은 작성일 기준입니다. 기록을 나중에 고치면 숫자가 달라질 수 있습니다.'))
}

// 이번 달부터 지난 달 순으로
const recentMonths = (today) => Array.from({ length: MONTHS_BACK }).reduce(
  (list) => [...list, monthOf(addDays(`${list.at(-1)}-01`, -1))], [monthOf(today)])

const monthlyPanel = ({ state, today, rerender }) => {
  const month = view.get().month || monthOf(today)
  const options = { month, today }
  return [
    h('div', { class: 'filters no-print' },
      field('연월', select('month', recentMonths(today), month, { onChange: (event) => { view.set({ month: event.target.value, memo: '' }); rerender() } })),
      docActions(`월간_인사_보고서_${month}`, () => monthlyReportCsv(state, options))),
    monthlyDoc(state, monthlyReport(state, options), today),
  ]
}

export const renderReports = (context) => {
  const tab = context.params.tab === 'monthly' ? 'monthly' : 'ledger'
  return h('div', {},
    h('div', { class: 'no-print' },
      pageHeader('보고서', '기록에서 바로 계산합니다. 제출한 문서는 PDF로 저장해 보관해 주세요.'),
      tabs(TABS, tab, (key) => context.navigate(`/reports?tab=${key}`))),
    tab === 'monthly' ? monthlyPanel(context) : ledgerPanel(context))
}
