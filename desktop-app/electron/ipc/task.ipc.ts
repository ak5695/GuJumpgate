import { ipcMain, BrowserWindow } from 'electron'
import type { Task, IpcResponse, DashboardStats } from '@shared/types'
import { taskQueue } from '../engine/task-queue'
import { getDb } from '../db'

export function registerTaskIpc(mainWindow: BrowserWindow): void {
  const db = getDb()

  // 监听任务更新，推送到渲染进程
  taskQueue.on('task:updated', (task: Task) => {
    mainWindow.webContents.send('task:updated', task)
  })
  taskQueue.on('task:created', (task: Task) => {
    mainWindow.webContents.send('task:created', task)
  })

  // 获取任务列表
  ipcMain.handle('task:list', (): IpcResponse<Task[]> => {
    return { success: true, data: taskQueue.getAll() }
  })

  // 暂停/恢复队列
  ipcMain.handle('task:pause',  (): IpcResponse => { taskQueue.pause();  return { success: true } })
  ipcMain.handle('task:resume', (): IpcResponse => { taskQueue.resume(); return { success: true } })
  ipcMain.handle('task:clear',  (): IpcResponse => { taskQueue.cancelAll(); return { success: true } })

  // 仪表板统计
  ipcMain.handle('dashboard:stats', (): IpcResponse<DashboardStats> => {
    try {
      const today = new Date().toISOString().slice(0, 10)

      const todayScraped = (db.prepare(`
        SELECT COUNT(*) as n FROM products WHERE date(created_at / 1000, 'unixepoch') = ?
      `).get(today) as { n: number }).n

      const totalProducts      = (db.prepare('SELECT COUNT(*) as n FROM products').get() as { n: number }).n
      const totalSuppliers     = (db.prepare('SELECT COUNT(*) as n FROM suppliers').get() as { n: number }).n
      const qualifiedSuppliers = (db.prepare('SELECT COUNT(*) as n FROM suppliers WHERE is_qualified = 1').get() as { n: number }).n
      const pendingMessages    = (db.prepare("SELECT COUNT(*) as n FROM suppliers WHERE contact_status = 'pending' AND is_qualified = 1").get() as { n: number }).n
      const pendingAssignments = (db.prepare("SELECT COUNT(*) as n FROM assignments WHERE status = 'pending'").get() as { n: number }).n

      const todayListed = (db.prepare(`
        SELECT COUNT(*) as n FROM daily_quota_log WHERE date = ?
      `).get(today) as { n: number }).n

      return {
        success: true,
        data: {
          todayScraped,
          totalProducts,
          totalSuppliers,
          qualifiedSuppliers,
          pendingMessages,
          pendingAssignments,
          todayListed,
          runningTasks: taskQueue.getAll().filter(t => t.status === 'running').length,
        },
      }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  })
}
