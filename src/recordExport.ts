import type { GroupingRecord, Student } from './types'

export type RecordExportFormat = 'xlsx' | 'pdf'

export interface RecordExportMember {
  seat: string
  name: string
}

export interface RecordExportGroup {
  name: string
  members: RecordExportMember[]
}

export interface RecordExportModel {
  schoolName: string
  classroomLabel: string
  activityName: string
  activityAt: string
  presentCount: number
  groupCount: number
  groups: RecordExportGroup[]
}

function compareStudents(left: Student, right: Student) {
  const leftSeat = Number.parseInt(left.seat, 10)
  const rightSeat = Number.parseInt(right.seat, 10)
  const leftHasNumber = Number.isFinite(leftSeat)
  const rightHasNumber = Number.isFinite(rightSeat)

  if (leftHasNumber && rightHasNumber && leftSeat !== rightSeat) return leftSeat - rightSeat
  if (leftHasNumber !== rightHasNumber) return leftHasNumber ? -1 : 1
  const seatOrder = left.seat.localeCompare(right.seat, 'zh-TW', { numeric: true })
  if (seatOrder !== 0) return seatOrder
  return left.name.localeCompare(right.name, 'zh-TW')
}

export function buildRecordExportModel(record: GroupingRecord, schoolName: string): RecordExportModel {
  const studentsById = new Map(record.studentSnapshot.map((student) => [student.id, student]))
  const groups = record.groups.map((group) => ({
    name: group.name,
    members: group.studentIds
      .map((studentId) => studentsById.get(studentId))
      .filter((student): student is Student => Boolean(student))
      .sort(compareStudents)
      .map((student) => ({ seat: student.seat, name: student.name })),
  }))

  return {
    schoolName: schoolName.trim(),
    classroomLabel: record.classroomLabel,
    activityName: record.activityName,
    activityAt: record.activityAt,
    presentCount: groups.reduce((total, group) => total + group.members.length, 0),
    groupCount: groups.length,
    groups,
  }
}

export function recordExportBaseName(record: GroupingRecord) {
  const sanitized = `${record.activityName.trim() || '分組紀錄'}-分組名單`
    .replace(/[<>:"/\\|?*／＼\u0000-\u001f]/g, '_')
    .replace(/[. ]+$/g, '')
    .slice(0, 100)
  return sanitized || '分組名單'
}
