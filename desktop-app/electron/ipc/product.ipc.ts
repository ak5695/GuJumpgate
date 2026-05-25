import { ipcMain } from 'electron'
import { nanoid } from 'nanoid'
import type { ScrapeParams, IpcResponse, Product } from '@shared/types'
import { getDb } from '../db'
import { createProductRepo } from '../db/repositories/product.repo'
import { createTemplateRepo } from '../db/repositories/template.repo'
import { scrapeCategory, fetchProductImages } from '../automation/jd/product-scraper'
import { pricingEngine } from '../engine/pricing-engine'
import { taskQueue } from '../engine/task-queue'

export function registerProductIpc(): void {
  const db = getDb()
  const products  = createProductRepo(db)
  const templates = createTemplateRepo(db)

  // 获取商品列表
  ipcMain.handle('product:list', (_e, opts: {
    status?: string
    productType?: string
    limit?: number
    offset?: number
  }): IpcResponse<Product[]> => {
    try {
      return { success: true, data: products.findAll(opts) }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  })

  // 启动找品任务
  ipcMain.handle('product:scrape', (_e, params: ScrapeParams): IpcResponse<{ taskId: string }> => {
    const allTemplates = templates.findAll()

    const task = taskQueue.add('scrape_category', { params }, async (t) => {
      const results = await scrapeCategory({
        categoryId:      params.categoryId,
        minMonthlySales: params.minMonthlySales,
        maxPages:        params.maxPages,
        onProgress: (cur, total) => taskQueue.updateProgress(t.id, cur, total),
      })

      if (allTemplates.length === 0) {
        throw new Error('找不到加价模板，请先在「加价模板」页面检查默认模板')
      }

      // 计算产品类型和反算成本
      const enriched = results.map(p => {
        let template
        try {
          template = params.templateId
            ? (templates.findById(params.templateId) ?? pricingEngine.selectTemplate(p.monthlySales, allTemplates))
            : pricingEngine.selectTemplate(p.monthlySales, allTemplates)
        } catch {
          // selectTemplate 找不到默认模板时降级到第一个
          template = allTemplates[0]
        }

        const productType = p.monthlySales >= template.hotThreshold ? 'hot' : 'normal'

        try {
          const reversal = pricingEngine.calcMaxSourceCost(p.price, template)
          return {
            ...p,
            id:             nanoid(),
            productType,
            templateId:     template.id,
            maxSourceCost:  reversal.maxSourceCost,
            myTargetPrice:  reversal.myTargetPrice,
          } as Product
        } catch {
          // 反算失败（如竞品价为0）时仍保存商品，但不带成本信息
          return { ...p, id: nanoid(), productType, templateId: template.id } as Product
        }
      })

      products.upsertMany(enriched)
      return { count: enriched.length }
    })

    return { success: true, data: { taskId: task.id } }
  })

  // 获取单个商品详情图
  ipcMain.handle('product:fetchImages', async (_e, skuId: string): Promise<IpcResponse> => {
    try {
      const imgs = await fetchProductImages(skuId)
      return { success: true, data: imgs }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  })

  // 更新商品状态
  ipcMain.handle('product:updateStatus', (_e, id: string, status: Product['status']): IpcResponse => {
    try {
      products.updateStatus(id, status)
      return { success: true }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  })

  // 商品数量统计
  ipcMain.handle('product:count', (_e, status?: string): IpcResponse<number> => {
    return { success: true, data: products.count(status) }
  })
}
