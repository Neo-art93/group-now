import type { Constraints, Group, GroupingInput, GroupingOutcome, Student } from './types'

class UnionFind {
  private parent = new Map<string, string>()

  constructor(ids: string[]) {
    ids.forEach((id) => this.parent.set(id, id))
  }

  find(id: string): string {
    const parent = this.parent.get(id)
    if (!parent) throw new Error(`找不到學生：${id}`)
    if (parent === id) return id
    const root = this.find(parent)
    this.parent.set(id, root)
    return root
  }

  union(a: string, b: string) {
    const rootA = this.find(a)
    const rootB = this.find(b)
    if (rootA !== rootB) this.parent.set(rootB, rootA)
  }
}

function seededRandom(seed: number) {
  let value = seed >>> 0
  return () => {
    value += 0x6d2b79f5
    let t = value
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const copy = [...items]
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1))
    ;[copy[index], copy[target]] = [copy[target], copy[index]]
  }
  return copy
}

function targetSizes(total: number, requestedSize: number): number[] {
  const groupCount = Math.ceil(total / requestedSize)
  const base = Math.floor(total / groupCount)
  const extra = total % groupCount
  return Array.from({ length: groupCount }, (_, index) => base + (index < extra ? 1 : 0))
}

function balanceScore(groups: string[][], studentsById: Map<string, Student>, attributes: string[]) {
  let score = 0
  for (const attribute of attributes) {
    const values = new Set<string>()
    studentsById.forEach((student) => {
      const value = student.attributes[attribute]?.trim()
      if (value) values.add(value)
    })
    for (const value of values) {
      const counts = groups.map((group) =>
        group.reduce((count, id) => count + (studentsById.get(id)?.attributes[attribute] === value ? 1 : 0), 0),
      )
      score += Math.max(...counts) - Math.min(...counts)
    }
  }
  return score
}

export function validateManualGroups(groups: Group[], constraints: Constraints): string[] {
  const groupByStudent = new Map<string, string>()
  groups.forEach((group) => group.studentIds.forEach((id) => groupByStudent.set(id, group.id)))
  const warnings: string[] = []

  for (const constraint of constraints.pairs) {
    const assigned = constraint.studentIds.map((id) => groupByStudent.get(id)).filter(Boolean)
    if (assigned.length < 2) continue
    if (constraint.type === 'together' && new Set(assigned).size > 1) {
      warnings.push('有「必須同組」的學生目前分在不同組。')
    }
    if (constraint.type === 'apart' && new Set(assigned).size < assigned.length) {
      warnings.push('有「不可同組」的學生目前分在同一組。')
    }
  }
  const sizes = groups.map((group) => group.studentIds.length)
  if (sizes.length && Math.max(...sizes) - Math.min(...sizes) > 1) {
    warnings.push('目前各組人數相差超過 1 人。')
  }
  return [...new Set(warnings)]
}

export function createGroups(input: GroupingInput): GroupingOutcome {
  const present = new Set(input.presentStudentIds)
  const students = input.students.filter((student) => student.active && present.has(student.id))
  if (students.length === 0) return { ok: false, groups: [], error: '請至少勾選一位出席學生。', notes: [] }
  if (!Number.isInteger(input.groupSize) || input.groupSize < 1) {
    return { ok: false, groups: [], error: '每組人數必須是大於 0 的整數。', notes: [] }
  }

  const ids = students.map((student) => student.id)
  const studentsById = new Map(students.map((student) => [student.id, student]))
  const validPairs = input.constraints.pairs
    .map((constraint) => ({ ...constraint, studentIds: constraint.studentIds.filter((id) => present.has(id)) }))
    .filter((constraint) => constraint.studentIds.length > 1)

  const unionFind = new UnionFind(ids)
  validPairs
    .filter((constraint) => constraint.type === 'together')
    .forEach((constraint) => {
      const [first, ...rest] = constraint.studentIds
      rest.forEach((id) => unionFind.union(first, id))
    })

  for (const constraint of validPairs.filter((item) => item.type === 'apart')) {
    const roots = constraint.studentIds.map((id) => unionFind.find(id))
    if (new Set(roots).size < roots.length) {
      return {
        ok: false,
        groups: [],
        error: '條件衝突：同一批學生同時被設定為「必須同組」與「不可同組」。',
        notes: [],
      }
    }
  }

  const clustersByRoot = new Map<string, string[]>()
  ids.forEach((id) => {
    const root = unionFind.find(id)
    clustersByRoot.set(root, [...(clustersByRoot.get(root) ?? []), id])
  })
  const clusters = [...clustersByRoot.values()]
  const sizes = targetSizes(students.length, Math.min(input.groupSize, students.length))
  const maxSize = Math.max(...sizes)
  if (clusters.some((cluster) => cluster.length > maxSize)) {
    return {
      ok: false,
      groups: [],
      error: `條件無解：「必須同組」的人數超過單組可容納的 ${maxSize} 人。`,
      notes: [],
    }
  }

  const apartEdges = new Set<string>()
  validPairs
    .filter((constraint) => constraint.type === 'apart')
    .forEach((constraint) => {
      constraint.studentIds.forEach((a, index) => {
        constraint.studentIds.slice(index + 1).forEach((b) => {
          apartEdges.add([a, b].sort().join('|'))
        })
      })
    })

  const conflictsWithGroup = (cluster: string[], group: string[]) =>
    cluster.some((a) => group.some((b) => apartEdges.has([a, b].sort().join('|'))))

  const balanceAttributes = input.constraints.balances.map((item) => item.attribute).filter(Boolean)
  let best: string[][] | undefined
  let bestScore = Number.POSITIVE_INFINITY
  const baseSeed = input.seed ?? Date.now()
  const attempts = balanceAttributes.length ? 240 : 32

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const random = seededRandom(baseSeed + attempt * 7919)
    const shuffledSizes = shuffle(sizes, random)
    const groups = shuffledSizes.map(() => [] as string[])
    const orderedClusters = shuffle(clusters, random).sort((a, b) => {
      const degreeA = [...apartEdges].filter((edge) => a.some((id) => edge.includes(id))).length
      const degreeB = [...apartEdges].filter((edge) => b.some((id) => edge.includes(id))).length
      return b.length - a.length || degreeB - degreeA
    })

    const assign = (clusterIndex: number): boolean => {
      if (clusterIndex === orderedClusters.length) return true
      const cluster = orderedClusters[clusterIndex]
      const candidates = shuffle(groups.map((_, index) => index), random).sort((a, b) => groups[a].length - groups[b].length)
      for (const groupIndex of candidates) {
        if (groups[groupIndex].length + cluster.length > shuffledSizes[groupIndex]) continue
        if (conflictsWithGroup(cluster, groups[groupIndex])) continue
        groups[groupIndex].push(...cluster)
        if (assign(clusterIndex + 1)) return true
        groups[groupIndex].splice(groups[groupIndex].length - cluster.length, cluster.length)
      }
      return false
    }

    if (!assign(0)) continue
    const score = balanceScore(groups, studentsById, balanceAttributes)
    if (score < bestScore) {
      best = groups.map((group) => [...group])
      bestScore = score
      if (score === 0) break
    }
  }

  if (!best) {
    return {
      ok: false,
      groups: [],
      error: '目前的同組、不同組與人數條件無法同時滿足，請調整限制後再試。',
      notes: [],
    }
  }

  const notes: string[] = []
  if (balanceAttributes.length && bestScore > 0) notes.push('自訂屬性已盡量平均，但人數結構無法做到完全一致。')
  const groups = best.map((studentIds, index) => ({
    id: `group-${index + 1}`,
    name: `第 ${index + 1} 組`,
    studentIds: [...studentIds].sort((a, b) => {
      const seatA = studentsById.get(a)?.seat ?? ''
      const seatB = studentsById.get(b)?.seat ?? ''
      return seatA.localeCompare(seatB, 'zh-Hant', { numeric: true })
    }),
  }))

  return { ok: true, groups, notes, balanceScore: bestScore }
}
