import { ipcMain } from 'electron'
import type { IpcResponse, AccountConfig, MiaoshouConfig } from '@shared/types'
import { getDb } from '../db'
import { browserPool } from '../automation/browser-pool'
import { getMiaoshouClient } from '../integrations/miaoshou/client'

export function registerAuthIpc(): void {
  const db = getDb()

  // 获取所有账号状态
  ipcMain.handle('auth:list', (): IpcResponse<AccountConfig[]> => {
    try {
      const rows = db.prepare('SELECT * FROM account_configs').all()
      return { success: true, data: rows as AccountConfig[] }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  })

  // 打开登录窗口
  ipcMain.handle('auth:openLogin', async (_e, platform: 'jd' | '1688'): Promise<IpcResponse> => {
    try {
      const urls = {
        jd:     'https://passport.jd.com/new/login.aspx',
        '1688': 'https://login.1688.com/member/signin.htm',
      }
      const page = await browserPool.newPage(platform)
      await page.goto(urls[platform])
      return { success: true }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  })

  // 检查登录状态
  ipcMain.handle('auth:checkLogin', async (_e, platform: 'jd' | '1688'): Promise<IpcResponse<boolean>> => {
    try {
      const isLoggedIn = await browserPool.isLoggedIn(platform)
      db.prepare(`
        UPDATE account_configs
        SET is_logged_in = ?, last_login_at = CASE WHEN ? = 1 THEN ? ELSE last_login_at END
        WHERE platform = ?
      `).run(isLoggedIn ? 1 : 0, isLoggedIn ? 1 : 0, Date.now(), platform)

      return { success: true, data: isLoggedIn }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  })

  // 退出登录
  ipcMain.handle('auth:logout', async (_e, platform: 'jd' | '1688'): Promise<IpcResponse> => {
    try {
      await browserPool.closeContext(platform)
      db.prepare('UPDATE account_configs SET is_logged_in = 0 WHERE platform = ?').run(platform)
      return { success: true }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  })

  // 保存妙手配置
  ipcMain.handle('auth:saveMiaoshou', async (_e, config: MiaoshouConfig): Promise<IpcResponse> => {
    try {
      // 先验证配置是否有效
      const client = getMiaoshouClient(config)
      await client.getStores()   // 测试连接

      db.prepare(`
        INSERT OR REPLACE INTO app_config (key, value) VALUES ('miaoshou_config', ?)
      `).run(JSON.stringify(config))

      db.prepare('UPDATE account_configs SET is_logged_in = 1 WHERE platform = ?').run('miaoshou')

      return { success: true }
    } catch (err) {
      return { success: false, error: `妙手配置验证失败: ${String(err)}` }
    }
  })

  // 获取妙手配置
  ipcMain.handle('auth:getMiaoshouConfig', (): IpcResponse<MiaoshouConfig | null> => {
    const row = db.prepare("SELECT value FROM app_config WHERE key = 'miaoshou_config'").get() as { value: string } | undefined
    return { success: true, data: row ? JSON.parse(row.value) : null }
  })
}
