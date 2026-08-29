import type { AppData } from './types'

export function removeClassroom(data: AppData, classroomId: string): AppData {
  return { ...data, classes: data.classes.filter((classroom) => classroom.id !== classroomId) }
}
