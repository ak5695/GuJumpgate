import { chromium, BrowserContext } from 'playwright'
import { app } from 'electron'
import { join } from 'path'
import { mkdirSync } from 'fs'

type Platform = 'jd' | '1688'

class BrowserPool {
  private contexts = new Map<Platform, BrowserContext>()

  private sessionDir(platform: Platform): string {
    const dir = join(app.getPath('userData'), 'sessions', platform)
    mkdirSync(dir, { recursive: true })
    return dir
  }

  async getContext(platform: Platform): Promise<BrowserContext> {
    if (this.contexts.has(platform)) {
      return this.contexts.get(platform)!
    }

    const ctx = await chromium.launchPersistentContext(this.sessionDir(platform), {
      headless: false,
      viewport: { width: 1280, height: 800 },
      locale: 'zh-CN',
      timezoneId: 'Asia/Shanghai',
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ' +
        'AppleWebKit/537.36 (KHTML, like Gecko) ' +
        'Chrome/126.0.0.0 Safari/537.36',
      args: [
        '--disable-blink-features=AutomationControlled',
        '--no-sandbox',
        '--disable-dev-shm-usage',
      ],
    })

    // 注入反检测脚本
    await ctx.addInitScript(() => {
      Object.defineProperty(navigator, 'webdriver', { get: () => undefined })
      Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3] })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ;(window as any).chrome = { runtime: {} }
    })

    this.contexts.set(platform, ctx)
    return ctx
  }

  async newPage(platform: Platform) {
    const ctx = await this.getContext(platform)
    const page = await ctx.newPage()
    return page
  }

  async isLoggedIn(platform: Platform): Promise<boolean> {
    try {
      const ctx = await this.getContext(platform)
      const checkUrls: Record<Platform, string> = {
        jd:     'https://www.jd.com',
        '1688': 'https://www.1688.com',
      }
      const page = await ctx.newPage()
      await page.goto(checkUrls[platform], { waitUntil: 'domcontentloaded', timeout: 15000 })

      const loginIndicators: Record<Platform, string> = {
        jd:     '.nickname, .user-name, [data-alias="user"]',
        '1688': '.header-login-info .user-name, .mod-user-info',
      }

      const isLoggedIn = await page.$(loginIndicators[platform]) !== null
      await page.close()
      return isLoggedIn
    } catch {
      return false
    }
  }

  async closeContext(platform: Platform): Promise<void> {
    const ctx = this.contexts.get(platform)
    if (ctx) {
      await ctx.close()
      this.contexts.delete(platform)
    }
  }

  // 获取某平台所有已打开的页面（供 im-messenger 等使用）
  async getPages(platform: Platform) {
    const ctx = this.contexts.get(platform)
    return ctx ? ctx.pages() : []
  }

  async closeAll(): Promise<void> {
    for (const [platform] of this.contexts) {
      await this.closeContext(platform)
    }
  }
}

export const browserPool = new BrowserPool()
