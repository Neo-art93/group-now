import { describe, expect, it } from 'vitest'
import { removeClassroom } from './classroom'
import type { AppData, Classroom, GroupingRecord } from './types'

function classroom(id: string, name: string): Classroom {
  return {
    id,
    schoolYear: '115',
    semester: '上學期',
    name,
    subject: '',
    archived: false,
    students: [],
    defaultConstraints: { pairs: [], balances: [] },
  }
}

function record(classroomId: string): GroupingRecord {
  return {
    id: `record-${classroomId}`,
    classroomId,
    classroomLabel: '115學年度 上學期 201',
    activityName: '測試分組',
    activityAt: '2026-08-29T00:00:00.000Z',
    createdAt: '2026-08-29T00:00:00.000Z',
    groupSize: 4,
    presentStudentIds: [],
    absentStudentIds: [],
    studentSnapshot: [],
    constraints: { pairs: [], balances: [] },
    groups: [],
    manuallyAdjusted: false,
    overrides: [],
  }
}

describe('removeClassroom', () => {
  it('只刪除指定班級並保留其他班級與歷史紀錄', () => {
    const data: AppData = {
      version: 1,
      schoolName: '測試高中',
      classes: [classroom('class-201-a', '201'), classroom('class-201-b', '201'), classroom('class-203', '203')],
      records: [record('class-201-a'), record('class-203')],
      settings: { muted: false, volume: 0.5, reduceMotion: false, displayMode: 'seat-name' },
    }

    const next = removeClassroom(data, 'class-201-b')

    expect(next.classes.map((item) => item.id)).toEqual(['class-201-a', 'class-203'])
    expect(next.records).toEqual(data.records)
    expect(next).not.toBe(data)
  })
})
