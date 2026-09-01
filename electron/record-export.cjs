const ExcelJS = require('exceljs')

const GROUP_COLORS = ['16A6A1', 'F98B6D', 'FFD166', '5BA8FF', 'B48EFA']

function text(value, maxLength = 240) {
  return String(value ?? '').trim().slice(0, maxLength)
}

function normalizeModel(input) {
  const groups = Array.isArray(input?.groups)
    ? input.groups.slice(0, 100).map((group, index) => ({
        name: text(group?.name, 80) || `第 ${index + 1} 組`,
        members: Array.isArray(group?.members)
          ? group.members.slice(0, 100).map((member) => ({
              seat: text(member?.seat, 40),
              name: text(member?.name, 100),
            }))
          : [],
      }))
    : []

  return {
    schoolName: text(input?.schoolName, 120),
    classroomLabel: text(input?.classroomLabel),
    activityName: text(input?.activityName) || '分組紀錄',
    activityAt: text(input?.activityAt, 80),
    presentCount: groups.reduce((total, group) => total + group.members.length, 0),
    groupCount: groups.length,
    groups,
  }
}

function displayDate(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('zh-TW', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

async function createRecordXlsxBuffer(input) {
  const model = normalizeModel(input)
  const workbook = new ExcelJS.Workbook()
  workbook.creator = '分組一下！'
  workbook.created = new Date()
  workbook.subject = '班級分組名單'
  workbook.title = `${model.activityName}－分組名單`

  const sheet = workbook.addWorksheet('分組名單', {
    views: [{ state: 'frozen', ySplit: 6, showGridLines: false }],
    pageSetup: {
      paperSize: 9,
      orientation: 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.35, right: 0.35, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
    },
  })

  sheet.columns = [
    { key: 'group', width: 16 },
    { key: 'seat', width: 12 },
    { key: 'name', width: 28 },
  ]
  sheet.mergeCells('A1:C1')
  sheet.getCell('A1').value = `${model.activityName}－分組名單`
  sheet.getCell('A1').font = { name: 'Microsoft JhengHei', size: 20, bold: true, color: { argb: 'FFFFFFFF' } }
  sheet.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' }
  sheet.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B2545' } }
  sheet.getRow(1).height = 34

  const schoolAndClass = [model.schoolName, model.classroomLabel].filter(Boolean).join('｜')
  const metaRows = [
    ['A2:C2', schoolAndClass],
    ['A3:C3', `活動：${model.activityName}`],
    ['A4:C4', `日期：${displayDate(model.activityAt)}　出席：${model.presentCount} 人　組數：${model.groupCount} 組`],
  ]
  for (const [range, value] of metaRows) {
    sheet.mergeCells(range)
    const cell = sheet.getCell(range.split(':')[0])
    cell.value = value
    cell.font = { name: 'Microsoft JhengHei', size: 11, color: { argb: 'FF334155' } }
    cell.alignment = { vertical: 'middle', wrapText: true }
  }

  const header = sheet.getRow(6)
  header.values = ['組別', '座號', '姓名']
  header.height = 25
  header.eachCell((cell) => {
    cell.font = { name: 'Microsoft JhengHei', size: 11, bold: true, color: { argb: 'FFFFFFFF' } }
    cell.alignment = { horizontal: 'center', vertical: 'middle' }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4D78' } }
    cell.border = { bottom: { style: 'medium', color: { argb: 'FF16A6A1' } } }
  })

  for (const [groupIndex, group] of model.groups.entries()) {
    const members = group.members.length ? group.members : [{ seat: '', name: '（本組無學生）' }]
    for (const member of members) {
      const row = sheet.addRow([group.name, member.seat, member.name || `${member.seat} 號`])
      row.height = 23
      row.eachCell((cell, columnNumber) => {
        cell.font = { name: 'Microsoft JhengHei', size: 11, color: { argb: 'FF1F2937' } }
        cell.alignment = {
          horizontal: columnNumber === 2 ? 'center' : 'left',
          vertical: 'middle',
          wrapText: true,
        }
        cell.border = { bottom: { style: 'thin', color: { argb: 'FFDCE5EE' } } }
      })
      row.getCell(1).font = { name: 'Microsoft JhengHei', size: 11, bold: true, color: { argb: 'FF0B2545' } }
      row.getCell(1).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: `33${GROUP_COLORS[groupIndex % GROUP_COLORS.length]}` },
      }
    }
  }

  const endRow = Math.max(sheet.rowCount, 6)
  sheet.autoFilter = { from: 'A6', to: `C${endRow}` }
  sheet.pageSetup.printArea = `A1:C${endRow}`
  sheet.headerFooter.oddFooter = '分組一下！｜第 &P 頁，共 &N 頁'

  const output = await workbook.xlsx.writeBuffer()
  return Buffer.from(output)
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function buildRecordPdfHtml(input) {
  const model = normalizeModel(input)
  const groupCards = model.groups.map((group, groupIndex) => {
    const members = group.members.length
      ? group.members.map((member) => `<tr><td>${escapeHtml(member.seat || '—')}</td><td>${escapeHtml(member.name || `${member.seat} 號`)}</td></tr>`).join('')
      : '<tr><td colspan="2">本組無學生</td></tr>'
    return `<section class="group-card" style="--accent:#${GROUP_COLORS[groupIndex % GROUP_COLORS.length]}">
      <h2><span>${String(groupIndex + 1).padStart(2, '0')}</span>${escapeHtml(group.name)}<small>${group.members.length} 人</small></h2>
      <table><thead><tr><th>座號</th><th>姓名</th></tr></thead><tbody>${members}</tbody></table>
    </section>`
  }).join('')

  return `<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8"><title>${escapeHtml(model.activityName)}－分組名單</title>
<style>
  @page { size: A4 landscape; margin: 10mm; }
  * { box-sizing: border-box; }
  body { margin: 0; color: #10233b; background: white; font-family: "Microsoft JhengHei", "PingFang TC", sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  header { padding: 10px 14px 12px; margin-bottom: 12px; border-radius: 12px; color: white; background: linear-gradient(120deg, #0b2545, #1f4d78); }
  header h1 { margin: 0 0 5px; font-size: 24px; }
  header p { margin: 2px 0; font-size: 11px; color: #dcecff; }
  .summary { display: flex; gap: 14px; margin-top: 8px; font-weight: 700; color: #7ff4ec; }
  main { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; align-items: start; }
  .group-card { break-inside: avoid; overflow: hidden; border: 1px solid #d5e0ea; border-top: 5px solid var(--accent); border-radius: 10px; background: #fff; }
  h2 { display: grid; grid-template-columns: 32px 1fr auto; align-items: center; gap: 8px; margin: 0; padding: 8px 10px; font-size: 15px; background: #f4f8fb; }
  h2 span { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 8px; color: #071426; background: var(--accent); font-size: 12px; }
  h2 small { color: #536579; font-size: 10px; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  th, td { padding: 5px 8px; border-bottom: 1px solid #e6edf3; text-align: left; }
  th:first-child, td:first-child { width: 30%; text-align: center; }
  th { color: #536579; background: #fbfdff; }
  footer { margin-top: 8px; text-align: right; color: #66788a; font-size: 9px; }
</style></head><body>
  <header>
    <h1>${escapeHtml(model.activityName)}－分組名單</h1>
    <p>${escapeHtml([model.schoolName, model.classroomLabel].filter(Boolean).join('｜'))}</p>
    <p>${escapeHtml(displayDate(model.activityAt))}</p>
    <div class="summary"><span>出席 ${model.presentCount} 人</span><span>${model.groupCount} 組</span></div>
  </header>
  <main>${groupCards}</main>
  <footer>由「分組一下！」匯出</footer>
</body></html>`
}

module.exports = {
  buildRecordPdfHtml,
  createRecordXlsxBuffer,
  normalizeModel,
}
