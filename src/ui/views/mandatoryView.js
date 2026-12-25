// 교육 이력 → 의무교육 점검: 과정마다 진행 막대와 부서별 미이수자
import { isMandatoryUrgent } from '../../domain/dashboardQuestions.js'
import { yearOf } from '../../domain/dates.js'
import { mandatoryStatus } from '../../domain/mandatory.js'
import { groupByDept, shortNames } from '../../domain/peopleGroups.js'
import { button, createViewState, inlineField, select } from '../components.js'
import { progressBar } from '../courseProgress.js'
import { h } from '../dom.js'

const view = createViewState({ year: 0 })
const yearShown = (today) => view.get().year || yearOf(today)

export const mandatoryYearField = (today, rerender) => {
  const years = [yearOf(today) - 1, yearOf(today)]
  return h('div', { class: 'tabs-side' }, inlineField('연도', select('year', years, yearShown(today), {
    onChange: (event) => { view.set({ year: Number(event.target.value) }); rerender() },
  })))
}

const peopleByDept = (state, people) => {
  const names = shortNames(people)
  return h('ul', { class: 'dept-people' }, groupByDept(people, state.departments).map((group) => h('li', {},
    h('span', { class: 'dept-name' }, group.name),
    h('span', {}, group.people.flatMap((e, i) => [i ? ', ' : null, h('a', { href: `#/employee?id=${e.id}` }, names.get(e.id))])))))
}

const courseCard = (state, { course, targets, incomplete }, { urgent, onRecord }) => {
  const done = targets.length - incomplete.length
  return h('section', { class: 'panel' },
    h('div', { class: 'panel-head' }, h('h2', {}, `${course.title} · 연간 ${course.requiredHours}시간`),
      incomplete.length ? button('미이수자 수강 기록하기', onRecord, 'btn-small', { 'aria-label': `${course.title} 미이수자 수강 기록하기` }) : null),
    targets.length ? h('div', { class: `course-meter ${urgent && incomplete.length ? 'urgent' : ''}` }, progressBar(done, targets.length)) : null,
    incomplete.length ? peopleByDept(state, incomplete)
      : h('p', { class: 'muted' }, targets.length ? '모두 이수했습니다.' : '대상 직원이 없습니다.'))
}

export const mandatoryPanel = (state, today, startRecording) => {
  const year = yearShown(today)
  const isThisYear = year === yearOf(today)
  const rows = mandatoryStatus(state, year)
  if (!rows.length) return h('p', { class: 'muted' }, '법정 의무교육으로 표시한 과정이 없습니다. 교육과정에서 「법정 의무교육」을 체크해 주세요.')
  return h('div', { class: 'two-col mandatory-cards' }, rows.map((row) => courseCard(state, row, {
    urgent: !isThisYear || isMandatoryUrgent(today),
    // 지난 연도는 올해 날짜로 잘못 기록되지 않게 교육일을 비워 둔다
    onRecord: () => startRecording({ course: row.course, people: row.incomplete, date: isThisYear ? today : '' }),
  })))
}
