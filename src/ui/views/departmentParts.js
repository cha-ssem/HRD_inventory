// 부서 현황 첫 화면과 상세가 함께 쓰는 작은 부품
import { formatNumber, h } from '../dom.js'

export const deptLink = (dept) => h('a', { href: `#/departments?id=${dept.id}` }, dept.name)
export const personLink = ({ id, name }) => h('a', { href: `#/employee?id=${id}` }, name)
export const num = (label, render) => ({ label, class: 'num', render })
export const hoursText = (hours) => `${formatNumber(hours)}시간`

// 0은 흐리게 해서 건수가 있는 칸이 눈에 띄게 한다
export const zeroDim = (count, unit = '') => h('span', { class: count ? 'has-count' : 'zero' }, `${count}${unit}`)
