// 의무교육 과정 한 줄: 과정 이름, 진행 막대, 이수 인원 (대시보드, 부서 현황, 의무교육 점검이 함께 쓴다)
import { h } from './dom.js'

// 진행 막대와 이수 인원
export const progressBar = (done, total) => [
  h('span', { class: 'course-track', 'aria-hidden': 'true' }, h('span', { class: 'course-fill', style: `width: ${(done / total) * 100}%` })),
  h('span', { class: 'course-count', title: `${total - done}명 남음` }, `${done}/${total}명 이수`),
]

// title: 글자나 링크, note: 막대 아래에 붙일 내용. 남은 사람이 있을 때만 주의 색을 쓴다
export const courseProgress = ({ title, done, total, urgent, note = null }) =>
  h('li', { class: `course-progress ${urgent && done < total ? 'urgent' : ''}` },
    h('span', { class: 'course-title' }, title),
    progressBar(done, total),
    note ? h('div', { class: 'course-note' }, note) : null)
