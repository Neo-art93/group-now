import { describe, expect, it } from 'vitest'
import { createGroups, validateManualGroups } from './grouping'
import type { Student } from './types'

const students: Student[] = Array.from({ length: 32 }, (_, index) => ({
  id: `s${index + 1}`,
  seat: String(index + 1),
  name: `學生${index + 1}`,
  active: true,
  attributes: { 程度: ['A', 'B', 'C'][index % 3] },
}))

describe('createGroups', () => {
  it('平均分配無法整除的人數', () => {
    const result = createGroups({ students, presentStudentIds: students.map((s) => s.id), groupSize: 5, constraints: { pairs: [], balances: [] }, seed: 12 })
    expect(result.ok).toBe(true)
    expect(result.groups).toHaveLength(7)
    expect(result.groups.map((group) => group.studentIds.length).sort()).toEqual([4, 4, 4, 5, 5, 5, 5])
  })

  it('同時滿足必須同組與不可同組', () => {
    const result = createGroups({
      students: students.slice(0, 12),
      presentStudentIds: students.slice(0, 12).map((s) => s.id),
      groupSize: 4,
      constraints: {
        pairs: [
          { id: 't1', type: 'together', studentIds: ['s1', 's2'] },
          { id: 'a1', type: 'apart', studentIds: ['s1', 's3'] },
        ],
        balances: [{ id: 'b1', attribute: '程度' }],
      },
      seed: 99,
    })
    expect(result.ok).toBe(true)
    const groupOf = (id: string) => result.groups.findIndex((group) => group.studentIds.includes(id))
    expect(groupOf('s1')).toBe(groupOf('s2'))
    expect(groupOf('s1')).not.toBe(groupOf('s3'))
  })

  it('拒絕互相衝突的硬性條件', () => {
    const result = createGroups({
      students: students.slice(0, 6),
      presentStudentIds: students.slice(0, 6).map((s) => s.id),
      groupSize: 3,
      constraints: {
        pairs: [
          { id: 't1', type: 'together', studentIds: ['s1', 's2'] },
          { id: 'a1', type: 'apart', studentIds: ['s1', 's2'] },
        ],
        balances: [],
      },
    })
    expect(result.ok).toBe(false)
    expect(result.error).toContain('條件衝突')
  })

  it('手動調整後能偵測限制與人數警告', () => {
    const warnings = validateManualGroups(
      [
        { id: 'g1', name: '第 1 組', studentIds: ['s1', 's2', 's3', 's4'] },
        { id: 'g2', name: '第 2 組', studentIds: ['s5'] },
      ],
      { pairs: [{ id: 'a1', type: 'apart', studentIds: ['s1', 's2'] }], balances: [] },
    )
    expect(warnings).toHaveLength(2)
  })
})
