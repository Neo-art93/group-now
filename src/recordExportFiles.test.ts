import { createRequire } from 'node:module'
import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import type { RecordExportModel } from './recordExport'

const require = createRequire(import.meta.url)
const {
  buildRecordPdfHtml,
  createRecordXlsxBuffer,
}: {
  buildRecordPdfHtml: (model: RecordExportModel) => string
  createRecordXlsxBuffer: (model: RecordExportModel) => Promise<Buffer>
} = require('../electron/record-export.cjs')

const model: RecordExportModel = {
  schoolName: '範例高中',
  classroomLabel: '115學年度 上學期 高二甲・化學',
  activityName: '實驗分組',
  activityAt: '2026-09-01T01:30:00.000Z',
  presentCount: 3,
  groupCount: 2,
  groups: [
    { name: '第 1 組', members: [{ seat: '1', name: '王小明' }, { seat: '2', name: '李小華' }] },
    { name: '第 2 組', members: [{ seat: '3', name: '陳小美' }] },
  ],
}

describe('分組紀錄檔案產生器', () => {
  it('產生可讀回且包含完整名單的 Excel', async () => {
    const bytes = await createRecordXlsxBuffer(model)
    const workbook = new ExcelJS.Workbook()
    const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
    await workbook.xlsx.load(arrayBuffer)
    const sheet = workbook.getWorksheet('分組名單')

    expect(sheet).toBeDefined()
    expect(sheet?.getCell('A1').value).toBe('實驗分組－分組名單')
    expect(sheet?.getCell('A7').value).toBe('第 1 組')
    expect(sheet?.getCell('C7').value).toBe('王小明')
    expect(sheet?.getCell('C9').value).toBe('陳小美')
    expect(sheet?.views[0]).toMatchObject({ state: 'frozen', ySplit: 6 })
  })

  it('產生只含一般學生名單的 PDF HTML', () => {
    const html = buildRecordPdfHtml(model)

    expect(html).toContain('實驗分組－分組名單')
    expect(html).toContain('王小明')
    expect(html).toContain('陳小美')
    expect(html).not.toContain('constraints')
    expect(html).not.toContain('attributes')
  })
})
