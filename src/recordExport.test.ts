import { describe, expect, it } from 'vitest'
import { buildRecordExportModel, recordExportBaseName } from './recordExport'
import type { GroupingRecord } from './types'

const record: GroupingRecord = {
  id: 'record-1',
  classroomId: 'class-deleted',
  classroomLabel: '115學年度 上學期 高二甲・化學',
  activityName: '酸鹼滴定／第 1 次',
  activityAt: '2026-09-01T01:30:00.000Z',
  createdAt: '2026-09-01T01:31:00.000Z',
  groupSize: 2,
  presentStudentIds: ['student-10', 'student-2', 'student-1'],
  absentStudentIds: ['student-3'],
  studentSnapshot: [
    { id: 'student-1', seat: '1', name: '王小明', active: true, attributes: { 程度: 'A' } },
    { id: 'student-2', seat: '2', name: '李小華', active: true, attributes: { 程度: 'B' } },
    { id: 'student-3', seat: '3', name: '陳小美', active: true, attributes: { 程度: 'A' } },
    { id: 'student-10', seat: '10', name: '林大同', active: true, attributes: { 程度: 'C' } },
  ],
  constraints: {
    pairs: [{ id: 'apart-1', type: 'apart', studentIds: ['student-1', 'student-2'] }],
    balances: [{ id: 'balance-1', attribute: '程度' }],
  },
  groups: [
    { id: 'group-1', name: '第 1 組', studentIds: ['student-10', 'student-2'] },
    { id: 'group-2', name: '第 2 組', studentIds: ['student-1'] },
  ],
  manuallyAdjusted: true,
  overrides: [],
}

describe('分組紀錄匯出模型', () => {
  it('使用歷史快照建立完整且依座號排序的學生名單', () => {
    const model = buildRecordExportModel(record, '測試高中')

    expect(model.schoolName).toBe('測試高中')
    expect(model.classroomLabel).toBe(record.classroomLabel)
    expect(model.presentCount).toBe(3)
    expect(model.groups).toEqual([
      {
        name: '第 1 組',
        members: [
          { seat: '2', name: '李小華' },
          { seat: '10', name: '林大同' },
        ],
      },
      { name: '第 2 組', members: [{ seat: '1', name: '王小明' }] },
    ])
    expect(JSON.stringify(model)).not.toContain('程度')
    expect(JSON.stringify(model)).not.toContain('apart')
  })

  it('產生 Windows 可用且不含斜線的檔名', () => {
    expect(recordExportBaseName(record)).toBe('酸鹼滴定_第 1 次-分組名單')
  })
})
