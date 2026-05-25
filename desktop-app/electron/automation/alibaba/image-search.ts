import { nanoid } from 'nanoid'
import { createWriteStream, mkdirSync } from 'fs'
import { join } from 'path'
import { app } from 'electron'
import type { Supplier } from '@shared/types'
import { browserPool } from '../browser-pool'
import { randomDelay } from '../../engine/task-queue'

export interface ImageSearchResult {
  suppliers: Omit<Supplier, 'productId' | 'contactStatus' | 'isQualified' | 'ourTargetPrice' | 'maxCost' | 'createdAt' | 'updatedAt'>[]
  searchImageUrl: string
}

export async function searchByImage(
  productId: string,
  imageUrl: string,
  maxSourceCost: number
): Promise<ImageSearchResult> {
  const page = await browserPool.newPage('1688')

  try {
    // 下载图片到临时目录
    const tmpPath = await downloadImageToTemp(imageUrl)

    await page.goto('https://s.1688.com/image/upload.htm', {
      waitUntil: 'domcontentloaded',
      timeout: 15000,
    })
    await randomDelay(1000, 2000)

    // 点击上传按钮并选择文件
    const [fileChooser] = await Promise.all([
      page.waitForFileChooser({ timeout: 5000 }),
      page.click('[data-upload-btn], .upload-entry, .img-upload-btn, input[type="file"]'),
    ])
    await fileChooser.setFiles(tmpPath)

    // 等待搜索结果
    await page.waitForSelector('.offer-list-row, .sm-offer-item, [class*="offer"]', {
      timeout: 15000,
    })
    await randomDelay(1500, 2500)
    await autoScroll(page)

    const rawItems = await page.evaluate(() => {
      const selectors = [
        '.offer-item',
        '.sm-offer-item',
        '[data-offer-id]',
        '.list-item',
      ]

      let items: Element[] = []
      for (const sel of selectors) {
        items = Array.from(document.querySelectorAll(sel))
        if (items.length > 0) break
      }

      return items.slice(0, 30).map(el => {
        const titleEl  = el.querySelector('.title a, .offer-title a, h3 a')
        const priceEl  = el.querySelector('.price, .offer-price, [class*="price"]')
        const shopEl   = el.querySelector('.company-name a, .supplier-name a, [class*="company"]')
        const imgEl    = el.querySelector('img') as HTMLImageElement | null

        const priceText = priceEl?.textContent?.replace(/[^\d.~-]/g, '') ?? '0'
        const price = parseFloat(priceText.split(/[~-]/)[0]) || 0

        return {
          offerId:   el.getAttribute('data-offer-id') ?? el.getAttribute('data-id') ?? '',
          title:     titleEl?.textContent?.trim() ?? '',
          itemUrl:   (titleEl as HTMLAnchorElement)?.href ?? '',
          price,
          moq:       el.querySelector('.moq, [class*="moq"]')?.textContent?.trim() ?? '1件',
          shopName:  shopEl?.textContent?.trim() ?? '',
          shopUrl:   (shopEl as HTMLAnchorElement)?.href ?? '',
          img:       imgEl?.src ?? '',
        }
      })
    })

    const suppliers = rawItems
      .filter(item => item.price > 0 && item.title)
      .map((item, idx) => ({
        id:               nanoid(),
        shopName:         item.shopName,
        shopUrl:          item.shopUrl,
        itemUrl:          item.itemUrl,
        price:            item.price,
        moq:              item.moq,
        canJdExpress:     0 as const,
        supplierImage:    item.img,
        // 图搜结果越靠前相似度越高（1688按相关性排序）
        imageMatchScore:  Math.max(0, 1 - idx * 0.03),
      }))

    return {
      suppliers,
      searchImageUrl: imageUrl,
    }
  } finally {
    await page.close()
  }
}

async function downloadImageToTemp(imageUrl: string): Promise<string> {
  const tmpDir = join(app.getPath('temp'), 'jingmai-tool-imgs')
  mkdirSync(tmpDir, { recursive: true })

  const filename = `img_${nanoid(8)}.jpg`
  const filepath = join(tmpDir, filename)

  const response = await fetch(imageUrl)
  if (!response.ok) throw new Error(`图片下载失败: ${response.status}`)

  const buffer = await response.arrayBuffer()
  const { writeFileSync } = await import('fs')
  writeFileSync(filepath, Buffer.from(buffer))

  return filepath
}

async function autoScroll(page: import('playwright').Page): Promise<void> {
  await page.evaluate(async () => {
    window.scrollBy(0, 1200)
    await new Promise(r => setTimeout(r, 800))
  })
}
