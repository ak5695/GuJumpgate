import { browserPool } from '../browser-pool'
import { randomDelay } from '../../engine/task-queue'

// 每日发消息计数（防封）
const dailyMsgCount = { date: '', count: 0 }
const DAILY_MSG_LIMIT = 50

export interface SendMessageOptions {
  supplierShopUrl: string
  message: string
}

export async function sendMessage(opts: SendMessageOptions): Promise<{ success: boolean; error?: string }> {
  // 每日限额检查
  const today = new Date().toISOString().slice(0, 10)
  if (dailyMsgCount.date !== today) {
    dailyMsgCount.date  = today
    dailyMsgCount.count = 0
  }
  if (dailyMsgCount.count >= DAILY_MSG_LIMIT) {
    return { success: false, error: `今日发消息已达上限 ${DAILY_MSG_LIMIT} 条，请明天再试` }
  }

  const page = await browserPool.newPage('1688')

  try {
    // 进入供应商旺旺页面
    await page.goto(opts.supplierShopUrl, {
      waitUntil: 'domcontentloaded',
      timeout: 15000,
    })
    await randomDelay(1500, 3000)

    // 查找联系商家按钮
    const contactBtn = await page.$(
      '[data-spm*="contact"], .contact-btn a, .ww-btn, [class*="contact"]'
    )
    if (!contactBtn) {
      return { success: false, error: '找不到联系商家按钮' }
    }

    // 监听新页面（旺旺弹窗/新标签页）— 必须先拿到 ctx 再注册监听，否则有竞态
    const ctx = await browserPool.getContext('1688')
    const newPagePromise = new Promise<import('playwright').Page | null>(resolve => {
      const timer = setTimeout(() => resolve(null), 8000)
      ctx.once('page', (p) => { clearTimeout(timer); resolve(p) })
    })

    await contactBtn.click()
    await randomDelay(2000, 4000)

    // 先等新页面，超时则从已有页面里取最后一个
    let imPage = await newPagePromise
    if (!imPage) {
      const pages = await browserPool.getPages('1688')
      imPage = pages[pages.length - 1] ?? null
    }

    if (!imPage) {
      return { success: false, error: '旺旺窗口未打开' }
    }

    await imPage.waitForSelector(
      '[contenteditable], .msg-input, textarea[placeholder*="输入"]',
      { timeout: 8000 }
    )

    const inputSel = '[contenteditable], .msg-input, textarea'
    await imPage.click(inputSel)
    await randomDelay(500, 1000)

    // 模拟人工打字
    for (const char of opts.message) {
      await imPage.keyboard.type(char, { delay: 30 + Math.random() * 50 })
    }

    await randomDelay(800, 1500)
    await imPage.keyboard.press('Enter')

    dailyMsgCount.count++
    return { success: true }
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) }
  } finally {
    await page.close()
  }
}

// 渲染消息模板
export function renderTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => vars[key] ?? `{{${key}}}`)
}
