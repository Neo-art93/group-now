import readExcelFile, { type CellValue } from 'read-excel-file/universal'
import { read, utils, type WorkBook } from 'xlsx'

export interface ParsedWorksheet {
  sheetName: string
  headers: string[]
  rows: string[][]
  suggestedSeatColumn: number
  suggestedNameColumn: number
}

export function normalizeSeatForMatch(value: string): string {
  const trimmed = value.trim()
  return /^\d+$/.test(trimmed) ? String(Number(trimmed)) : trimmed
}

function cellText(cell: CellValue | null): string {
  if (cell == null) return ''
  if (cell instanceof Date) return cell.toISOString()
  return String(cell)
}

interface RawWorksheet {
  sheetName: string
  data: unknown[][]
}

const OLE_COMPOUND_FILE_MAGIC = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]
const SEAT_HEADER = /座號|座次|號碼|(?:^|[\s_])(number|no\.?)(?:[\s_]|$)/i
const NAME_HEADER = /姓名|學生姓名|名字|(?:^|[\s_])name(?:[\s_]|$)/i

function isLegacyExcel(buffer: ArrayBuffer): boolean {
  const bytes = new Uint8Array(buffer, 0, Math.min(buffer.byteLength, OLE_COMPOUND_FILE_MAGIC.length))
  return OLE_COMPOUND_FILE_MAGIC.every((value, index) => bytes[index] === value)
}

function sheetJsWorksheets(workbook: WorkBook): RawWorksheet[] {
  return workbook.SheetNames.map((sheetName) => ({
    sheetName,
    data: utils.sheet_to_json<unknown[]>(workbook.Sheets[sheetName], {
      header: 1,
      defval: '',
      raw: false,
      blankrows: true,
    }),
  }))
}

function headerScore(row: string[]): number {
  const hasSeat = row.some((cell) => SEAT_HEADER.test(cell))
  const hasName = row.some((cell) => NAME_HEADER.test(cell))
  if (!hasSeat && !hasName) return 0
  return (hasSeat ? 100 : 0) + (hasName ? 100 : 0) + Math.min(row.filter(Boolean).length, 20)
}

function normalizeWorksheet(sheets: RawWorksheet[]): ParsedWorksheet {
  const candidates = sheets
    .map((sheet) => ({
      sheetName: sheet.sheetName,
      rows: sheet.data.map((row) => row.map((cell) => cellText(cell as CellValue | null).trim())),
    }))
    .map((sheet) => {
      const searchableRows = sheet.rows.slice(0, 20)
      let headerIndex = 0
      let score = 0
      searchableRows.forEach((row, index) => {
        const currentScore = headerScore(row)
        if (currentScore > score) {
          score = currentScore
          headerIndex = index
        }
      })
      if (score === 0) headerIndex = Math.max(0, sheet.rows.findIndex((row) => row.some(Boolean)))
      return { ...sheet, headerIndex, score }
    })

  const selected = candidates.sort((left, right) => right.score - left.score)[0]
  if (!selected) throw new Error('Excel 沒有工作表。')

  const raw = selected.rows.slice(selected.headerIndex).filter((row) => row.some(Boolean))
  if (raw.length < 2) throw new Error('Excel 沒有足夠的名單資料。')

  const headers = raw[0].map((cell, index) => cell || `欄位 ${index + 1}`)
  const rows = raw.slice(1).map((row) => headers.map((_, index) => row[index] ?? ''))
  const seatGuess = headers.findIndex((item) => SEAT_HEADER.test(item))
  const nameGuess = headers.findIndex((item) => NAME_HEADER.test(item))
  return {
    sheetName: selected.sheetName,
    headers,
    rows,
    suggestedSeatColumn: seatGuess >= 0 ? seatGuess : 0,
    suggestedNameColumn: nameGuess >= 0 ? nameGuess : Math.min(1, headers.length - 1),
  }
}

export async function parseFirstWorksheet(buffer: ArrayBuffer): Promise<ParsedWorksheet> {
  if (isLegacyExcel(buffer)) {
    try {
      return normalizeWorksheet(sheetJsWorksheets(read(buffer, { type: 'array', dense: true })))
    } catch (error) {
      throw new Error(`舊版 Excel（.xls）讀取失敗：${error instanceof Error ? error.message : '檔案可能已損壞或受到密碼保護。'}`)
    }
  }

  const sheets = await readExcelFile(buffer)
  return normalizeWorksheet(sheets.map((sheet) => ({ sheetName: sheet.sheet, data: sheet.data })))
}
