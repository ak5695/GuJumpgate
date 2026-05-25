import { app, BrowserWindow, shell } from 'electron'
import { join } from 'path'
import { is } from '@electron-toolkit/utils'
import { getDb, closeDb } from './db'
import { registerAuthIpc }    from './ipc/auth.ipc'
import { registerProductIpc } from './ipc/product.ipc'
import { registerSupplierIpc } from './ipc/supplier.ipc'
import { registerStoreIpc }   from './ipc/store.ipc'
import { registerPricingIpc } from './ipc/pricing.ipc'
import { registerTaskIpc }    from './ipc/task.ipc'
import { browserPool }        from './automation/browser-pool'
import { getMiaoshouClient }  from './integrations/miaoshou/client'

let mainWindow: BrowserWindow | null = null

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width:           1280,
    height:          800,
    minWidth:        1024,
    minHeight:       680,
    titleBarStyle:   'hiddenInset',   // Mac 原生标题栏
    show:            false,
    webPreferences: {
      preload:            join(__dirname, '../preload/preload.js'),
      sandbox:            false,
      contextIsolation:   true,
      nodeIntegration:    false,
    },
  })

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show()
  })

  // 外部链接在浏览器打开
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
    mainWindow.webContents.openDevTools({ mode: 'detach' })
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  // 初始化数据库
  const db = getDb()

  // 恢复已保存的妙手配置
  const cfgRow = db.prepare("SELECT value FROM app_config WHERE key = 'miaoshou_config'").get() as { value: string } | undefined
  if (cfgRow) {
    try { getMiaoshouClient(JSON.parse(cfgRow.value)) } catch { /* 配置无效，忽略 */ }
  }

  // 注册所有 IPC
  registerAuthIpc()
  registerProductIpc()
  registerSupplierIpc()
  registerStoreIpc()
  registerPricingIpc()

  createWindow()

  // task IPC 需要 mainWindow
  if (mainWindow) {
    registerTaskIpc(mainWindow)
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', async () => {
  await browserPool.closeAll()
  closeDb()
  if (process.platform !== 'darwin') app.quit()
})
