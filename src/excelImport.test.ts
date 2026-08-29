import ExcelJS from 'exceljs'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { utils, write } from 'xlsx'
import { normalizeSeatForMatch, parseFirstWorksheet } from './excelImport'

function exactArrayBuffer(value: unknown): ArrayBuffer {
  const bytes = value as { length: number; [index: number]: number }
  const copy = new Uint8Array(bytes.length)
  for (let index = 0; index < bytes.length; index += 1) copy[index] = bytes[index]
  return copy.buffer
}

describe('parseFirstWorksheet', () => {
  it('比對座號時移除純數字座號的前導零', () => {
    expect(normalizeSeatForMatch('01')).toBe('1')
    expect(normalizeSeatForMatch('A01')).toBe('A01')
  })

  it('可讀取 Windows 驗收使用的真實 OOXML 名單', async () => {
    const fixturePath = fileURLToPath(new URL('../outputs/windows-usb-acceptance/測試名單.xlsx', import.meta.url))
    const file = await readFile(fixturePath)
    const parsed = await parseFirstWorksheet(new Uint8Array(file).buffer)

    expect(parsed.sheetName).toBe('高一3班')
    expect(parsed.headers).toContain('座號')
    expect(parsed.headers).toContain('姓名')
    expect(parsed.rows).toHaveLength(32)
    expect(parsed.rows[0]).toContain('測試學生01')
  })

  it('讀取真實 xlsx 緩衝並辨識座號與姓名欄', async () => {
    const workbook = new ExcelJS.Workbook()
    const sheet = workbook.addWorksheet('高一3班')
    sheet.addRow(['備註', '學生姓名', '座號'])
    sheet.addRow(['轉入', '王小明', 7])
    sheet.addRow(['', '林小華', 12])
    const buffer = await workbook.xlsx.writeBuffer()

    const parsed = await parseFirstWorksheet(exactArrayBuffer(buffer))
    expect(parsed.sheetName).toBe('高一3班')
    expect(parsed.suggestedSeatColumn).toBe(2)
    expect(parsed.suggestedNameColumn).toBe(1)
    expect(parsed.rows).toEqual([
      ['轉入', '王小明', '7'],
      ['', '林小華', '12'],
    ])
  })

  it('可讀取含前置標題列的 Excel 97-2003 xls 名單', async () => {
    const workbook = utils.book_new()
    const worksheet = utils.aoa_to_sheet([
      ['學生名單'],
      ['115 學年度'],
      [],
      ['班級', '座號', '學號', '', '姓名'],
      ['201', '01', 'A001', '', '測試學生甲'],
      ['201', '07', 'A007', '', '測試學生乙'],
    ])
    utils.book_append_sheet(workbook, worksheet, '舊版名單')
    const buffer = write(workbook, { type: 'array', bookType: 'biff8' }) as ArrayBuffer

    const parsed = await parseFirstWorksheet(buffer)

    expect(parsed.sheetName).toBe('舊版名單')
    expect(parsed.headers).toEqual(['班級', '座號', '學號', '欄位 4', '姓名'])
    expect(parsed.suggestedSeatColumn).toBe(1)
    expect(parsed.suggestedNameColumn).toBe(4)
    expect(parsed.rows).toEqual([
      ['201', '01', 'A001', '', '測試學生甲'],
      ['201', '07', 'A007', '', '測試學生乙'],
    ])
  })

  it('拒絕沒有名單資料的工作表', async () => {
    const workbook = new ExcelJS.Workbook()
    workbook.addWorksheet('空白').addRow(['座號', '姓名'])
    const buffer = await workbook.xlsx.writeBuffer()
    await expect(parseFirstWorksheet(exactArrayBuffer(buffer))).rejects.toThrow('沒有足夠')
  })
})
