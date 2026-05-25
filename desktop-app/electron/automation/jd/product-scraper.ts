import { nanoid } from 'nanoid'
import type { Product } from '@shared/types'
import { browserPool } from '../browser-pool'
import { randomDelay } from '../../engine/task-queue'

export interface ScrapeOptions {
  categoryId: string       // 如 "670,671,672"
  minMonthlySales: number
  maxPages: number
  onProgress?: (current: number, total: number) => void
}

// 京东类目页抓取
export async function scrapeCategory(opts: ScrapeOptions): Promise<Product[]> {
  const page = await browserPool.newPage('jd')
  const results: Product[] = []
  const salesMap = new Map<string, number>()

  // 拦截销量汇总接口
  page.on('response', async (response) => {
    const url = response.url()
    if (url.includes('productCommentSummaries') || url.includes('skuProductPageComments')) {
      try {
        const json = await response.json()
        const counts = json?.CommentsCount ?? json?.data?.CommentsCount ?? []
        for (const item of counts) {
          const skuId = String(item.SkuId ?? item.skuId ?? '')
          const count = item.ShowCount ?? item.commentCountStr ?? 0
          if (skuId) salesMap.set(skuId, typeof count === 'number' ? count : parseInt(count) || 0)
        }
      } catch { /* ignore */ }
    }
  })

  for (let p = 0; p < opts.maxPages; p++) {
    const pageParam = p * 2 + 1   // JD 类目页 page 参数为奇数
    const url = `https://list.jd.com/list.html?cat=${opts.categoryId}&sort=sort_salenum_asc&page=${pageParam}&s=1&click=0`

    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 })
      await randomDelay(1000, 2500)
      await autoScroll(page)
      await randomDelay(1500, 3000)

      const items = await page.evaluate(() => {
        return Array.from(document.querySelectorAll('#J_goodsList li.gl-item')).map(el => {
          const skuId   = el.getAttribute('data-sku') ?? ''
          const spuId   = el.getAttribute('data-spu') ?? ''
          const title   = el.querySelector('.p-name em')?.textContent?.trim() ?? ''
          const priceEl = el.querySelector('.p-price i') ?? el.querySelector('.p-price strong i')
          const price   = parseFloat(priceEl?.textContent?.replace(/[^\d.]/g, '') ?? '0')
          const imgEl   = el.querySelector('.p-img img') as HTMLImageElement | null
          const img     = imgEl?.src || imgEl?.getAttribute('data-lazy-img') || imgEl?.getAttribute('data-src') || ''
          const shopName = el.querySelector('.p-shop span a')?.textContent?.trim() ?? ''

          return { skuId, spuId, title, price, img, shopName }
        })
      })

      for (const item of items) {
        if (!item.skuId || !item.title) continue
        const monthlySales = salesMap.get(item.skuId) ?? 0
        if (monthlySales < opts.minMonthlySales && opts.minMonthlySales > 0) continue

        results.push({
          id:             nanoid(),
          platform:       'jd',
          skuId:          item.skuId,
          spuId:          item.spuId || undefined,
          title:          item.title,
          price:          item.price,
          monthlySales,
          productType:    'normal',   // 后续由pricing engine判断
          mainImage:      normalizeJdImage(item.img, 'n9'),
          carouselImages: [normalizeJdImage(item.img, 'n9')],
          category:       '',
          categoryId:     opts.categoryId,
          shopName:       item.shopName || undefined,
          detailUrl:      `https://item.jd.com/${item.skuId}.html`,
          status:         'pending',
          createdAt:      Date.now(),
          updatedAt:      Date.now(),
        })
      }

      opts.onProgress?.(p + 1, opts.maxPages)
    } catch (err) {
      console.error(`抓取第 ${p + 1} 页失败:`, err)
    }

    await randomDelay(2000, 4000)
  }

  await page.close()
  return results
}

// 抓取商品详情页的全量图片
export async function fetchProductImages(skuId: string): Promise<{
  mainImage: string
  carouselImages: string[]
  variantImages: string[]
}> {
  const page = await browserPool.newPage('jd')

  try {
    await page.goto(`https://item.jd.com/${skuId}.html`, {
      waitUntil: 'domcontentloaded',
      timeout: 20000,
    })
    await randomDelay(800, 1500)

    const imageData = await page.evaluate(() => {
      // 方法1：从全局变量取
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const pc = (window as any).pageConfig
      if (pc?.product?.imageList) {
        return {
          imageList: pc.product.imageList as string[],
          colorSize: (pc.product.colorSize ?? []) as Array<{ img?: string; image?: string }>,
        }
      }

      // 方法2：从 __PRELOADED_STATE__ 取
      const scripts = Array.from(document.querySelectorAll('script'))
      for (const s of scripts) {
        const text = s.textContent ?? ''
        const match = text.match(/"imageList"\s*:\s*(\[[^\]]+\])/)
        if (match) {
          try {
            return { imageList: JSON.parse(match[1]) as string[], colorSize: [] }
          } catch { /* continue */ }
        }
      }

      // 方法3：DOM兜底
      const imgs = Array.from(document.querySelectorAll('#spec-img, .lh img'))
        .map(el => (el as HTMLImageElement).src)
        .filter(Boolean)
      return { imageList: imgs, colorSize: [] }
    })

    const toFullUrl = (path: string) =>
      normalizeJdImage(path.startsWith('http') ? path : `jfs/${path}`, 'n9')

    const carouselImages = (imageData.imageList ?? []).map(toFullUrl).filter(Boolean)
    const variantImages  = (imageData.colorSize ?? [])
      .map((c) => toFullUrl(c.img ?? c.image ?? ''))
      .filter(Boolean)

    return {
      mainImage:      carouselImages[0] ?? '',
      carouselImages,
      variantImages,
    }
  } finally {
    await page.close()
  }
}

// 图片URL规范化（替换尺寸前缀）
function normalizeJdImage(url: string, size: 'n1' | 'n9' | 'n0'): string {
  if (!url) return ''
  if (url.startsWith('//')) url = 'https:' + url
  return url.replace(/360buyimg\.com\/\w+\//, `360buyimg.com/${size}/`)
}

async function autoScroll(page: import('playwright').Page): Promise<void> {
  await page.evaluate(async () => {
    await new Promise<void>((resolve) => {
      let total = 0
      const distance = 400
      const timer = setInterval(() => {
        window.scrollBy(0, distance)
        total += distance
        if (total >= document.body.scrollHeight) {
          clearInterval(timer)
          resolve()
        }
      }, 150)
    })
  })
}
