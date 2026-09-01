const { app, BrowserWindow, dialog, ipcMain } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const { buildRecordPdfHtml, createRecordXlsxBuffer } = require('./record-export.cjs')

const isDev = !app.isPackaged

function portableRoot() {
  if (isDev) return path.join(__dirname, '..')
  if (process.env.PORTABLE_EXECUTABLE_DIR) return process.env.PORTABLE_EXECUTABLE_DIR
  return path.dirname(process.execPath)
}

function dataDirectory() {
  return path.join(portableRoot(), '分組一下資料')
}

function dataFile() {
  return path.join(dataDirectory(), 'group-now-data.json')
}

function emptyData() {
  return { version: 1, schoolName: '', classes: [], records: [], settings: { muted: false, volume: 0.55, reduceMotion: false, displayMode: 'seat-name' } }
}

function ensureDataDirectory() {
  fs.mkdirSync(dataDirectory(), { recursive: true })
}

function loadData() {
  ensureDataDirectory()
  if (!fs.existsSync(dataFile())) return emptyData()
  try {
    return JSON.parse(fs.readFileSync(dataFile(), 'utf8'))
  } catch (error) {
    const broken = `${dataFile()}.broken-${Date.now()}`
    fs.copyFileSync(dataFile(), broken)
    throw new Error(`資料檔無法讀取，已保留副本：${broken}`)
  }
}

function saveData(data) {
  ensureDataDirectory()
  const target = dataFile()
  const temp = `${target}.tmp`
  fs.writeFileSync(temp, JSON.stringify(data, null, 2), 'utf8')
  fs.renameSync(temp, target)
  return { ok: true, savedAt: new Date().toISOString() }
}

function safeExportBaseName(value) {
  return String(value || '分組名單')
    .replace(/[<>:"/\\|?*／＼\u0000-\u001f]/g, '_')
    .replace(/[. ]+$/g, '')
    .slice(0, 100) || '分組名單'
}

async function createRecordPdfBuffer(model) {
  const exportWindow = new BrowserWindow({
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })
  try {
    const html = buildRecordPdfHtml(model)
    await exportWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
    await exportWindow.webContents.executeJavaScript('document.fonts.ready.then(() => true)')
    return await exportWindow.webContents.printToPDF({
      printBackground: true,
      preferCSSPageSize: true,
    })
  } finally {
    exportWindow.destroy()
  }
}

async function exportRecord(event, request) {
  const format = request?.format
  if (format !== 'xlsx' && format !== 'pdf') throw new Error('不支援的匯出格式。')
  const extension = format
  const baseName = safeExportBaseName(request?.baseName)
  const parent = BrowserWindow.fromWebContents(event.sender) || undefined
  const selection = await dialog.showSaveDialog(parent, {
    title: format === 'xlsx' ? '匯出 Excel 分組名單' : '匯出 PDF 分組名單',
    defaultPath: path.join(portableRoot(), `${baseName}.${extension}`),
    filters: format === 'xlsx'
      ? [{ name: 'Excel 活頁簿', extensions: ['xlsx'] }]
      : [{ name: 'PDF 文件', extensions: ['pdf'] }],
  })
  if (selection.canceled || !selection.filePath) return { ok: false, canceled: true }

  const output = format === 'xlsx'
    ? await createRecordXlsxBuffer(request?.model)
    : await createRecordPdfBuffer(request?.model)
  await fs.promises.writeFile(selection.filePath, output)
  return { ok: true, canceled: false, fileName: path.basename(selection.filePath) }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1080,
    minHeight: 700,
    backgroundColor: '#071426',
    title: '分組一下！',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event, targetUrl) => {
    const allowed = isDev ? targetUrl.startsWith('http://localhost:5173') : targetUrl.startsWith('file:')
    if (!allowed) event.preventDefault()
  })

  if (isDev) win.loadURL('http://localhost:5173')
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
}

app.whenReady().then(() => {
  app.on('web-contents-created', (_event, contents) => {
    contents.session.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false))
  })
  ipcMain.handle('data:load', () => loadData())
  ipcMain.handle('data:save', (_event, data) => saveData(data))
  ipcMain.handle('data:path', () => dataFile())
  ipcMain.handle('record:export', exportRecord)
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
