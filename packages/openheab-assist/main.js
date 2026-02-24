/**
 * OpenHeab Assist — Electron main process
 * Minimal window + tray; pairing, heartbeat, context digest (no raw screenshots).
 */

const { app, BrowserWindow, Tray, nativeImage } = require('electron')
const path = require('path')

const ASSIST_BASE = process.env.ASSIST_BASE_URL || process.env.APP_URL || 'https://app.executeos.com'

let mainWindow = null
let tray = null

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 420,
    height: 520,
    webPreferences: { nodeIntegration: false, contextIsolation: true },
    title: 'OpenHeab Assist',
  })
  mainWindow.loadURL(`${ASSIST_BASE}/app/assist?desktop=1`)
  mainWindow.on('close', (e) => {
    if (!app.isQuitting) {
      e.preventDefault()
      mainWindow.hide()
    }
  })
}

function createTray() {
  const icon = nativeImage.createEmpty()
  tray = new Tray(icon)
  tray.setToolTip('OpenHeab Assist')
  tray.on('click', () => {
    if (mainWindow) {
      mainWindow.show()
      mainWindow.focus()
    }
  })
}

app.whenReady().then(() => {
  createWindow()
  createTray()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
app.on('activate', () => {
  if (mainWindow) mainWindow.show()
})
app.on('before-quit', () => {
  app.isQuitting = true
})
