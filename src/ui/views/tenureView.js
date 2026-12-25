// 보고서 「근속·퇴사」 탭 (Step 6-2)
import { logoOf } from '../../domain/logo.js'
import { tenureCsv, tenureReport, tenureText } from '../../domain/tenure.js'
import { h } from '../dom.js'
import { docActions, docBlock, docHeader, docStats, docTable, rateText } from './reportParts.js'

const bandTable = (label, bands) => docTable(label, ['근속 기간', '인원', '비율'], bands.map((b) => [b.label, b.count, rateText(b.share)]))

const tenureDoc = (r, today, logo) => h('article', { class: 'doc doc-monthly', 'aria-label': '근속·퇴사 분석' },
  docHeader('근속·퇴사 분석', [`${today} 기준`], logo),
  docStats([
    ['headcount', '재직 인원', `${r.headcount}명`], ['average', '평균 근속', tenureText(r.averageMonths)],
    ['left', `${r.years[0].year}년 퇴사`, `${r.years[0].left}명`], ['rate', `${r.years[0].year}년 퇴사율`, rateText(r.years[0].rate)],
  ]),
  h('div', { class: 'doc-cols' },
    docBlock('1. 재직자의 근속 기간', bandTable('재직자 근속', r.bands)),
    docBlock(`2. 퇴사자의 근속 기간 (전체 ${r.leaverCount}명)`, bandTable('퇴사자 근속', r.leaverBands))),
  docBlock('3. 연도별 퇴사율',
    docTable('연도별 퇴사율', ['연도', '연초 인원', '연말 인원', '퇴사 인원', '퇴사율'],
      r.years.map((y) => [y.partial ? `${y.year}년 (오늘까지)` : `${y.year}년`, y.start, y.end, y.left, rateText(y.rate)])),
    h('p', { class: 'doc-note' }, '퇴사율은 그해 퇴사 인원을 연초와 연말 인원의 평균으로 나눈 값입니다. 시스템에 등록하지 않은 옛 퇴사자는 빠지므로, 지난 퇴사율은 실제보다 낮을 수 있습니다.')),
  docBlock(`4. ${r.years[0].year}년 부서별 퇴사 인원`,
    docTable('부서별 퇴사', ['부서', '지금 재직', '올해 퇴사'], r.departments.map((d) => [d.name, d.headcount, d.left])),
    h('p', { class: 'doc-note' }, '부서는 지금(퇴사자는 퇴사할 때) 소속 기준입니다. 인원이 적으면 비율이 크게 흔들려 인원수만 적었습니다.')))

export const tenurePanel = ({ state, today }) => [
  h('div', { class: 'filters no-print' }, docActions(`근속_퇴사_분석_${today}`, () => tenureCsv(state, today))),
  tenureDoc(tenureReport(state, today), today, logoOf(state)),
]
