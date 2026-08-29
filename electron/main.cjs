const { app, BrowserWindow, ipcMain } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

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
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
