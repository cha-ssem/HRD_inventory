// 직원을 짧은 이름과 부서별 묶음으로 보여 주기 위한 규칙

// 이름만 쓰되, 목록에 같은 이름이 있으면 구별되게 사번을 붙인다
export const shortNames = (people) => {
  const counts = people.reduce((acc, { name }) => new Map([...acc, [name, (acc.get(name) ?? 0) + 1]]), new Map())
  return new Map(people.map((e) => [e.id, counts.get(e.name) > 1 ? `${e.name} (${e.empNo})` : e.name]))
}

export const groupByDept = (people, departments) => {
  const known = new Set(departments.map((d) => d.id))
  const groups = departments.map((d) => ({ name: d.name, people: people.filter((e) => e.deptId === d.id) }))
  return [...groups, { name: '(없음)', people: people.filter((e) => !known.has(e.deptId)) }].filter((g) => g.people.length)
}
