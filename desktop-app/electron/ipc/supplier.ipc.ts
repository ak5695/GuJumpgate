import { ipcMain } from 'electron'
import { nanoid } from 'nanoid'
import type { Supplier, ImageSearchParams, IpcResponse } from '@shared/types'
import { getDb } from '../db'
import { createProductRepo } from '../db/repositories/product.repo'
import { createSupplierRepo } from '../db/repositories/supplier.repo'
import { createMessageTemplateRepo } from '../db/repositories/template.repo'
import { searchByImage } from '../automation/alibaba/image-search'
import { sendMessage, renderTemplate } from '../automation/alibaba/im-messenger'
import { taskQueue } from '../engine/task-queue'

export function registerSupplierIpc(): void {
  const db = getDb()
  const products  = createProductRepo(db)
  const suppliers = createSupplierRepo(db)
  const msgTpls   = createMessageTemplateRepo(db)

  // 获取供应商列表
  ipcMain.handle('supplier:list', (_e, opts: {
    productId?: string
    qualified?: boolean
    limit?: number
    offset?: number
  }): IpcResponse<Supplier[]> => {
    try {
      const data = opts.productId
        ? suppliers.findByProduct(opts.productId)
        : opts.qualified === true
          ? suppliers.findQualified({ limit: opts.limit, offset: opts.offset })
          : opts.qualified === false
            ? suppliers.findAll({ limit: opts.limit, offset: opts.offset })
            : suppliers.findAll({ limit: opts.limit, offset: opts.offset })
      return { success: true, data }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  })

  // 对单个商品启动图搜
  ipcMain.handle('supplier:imageSearch', (_e, params: ImageSearchParams): IpcResponse<{ taskId: string }> => {
    const product = products.findById(params.productId)
    if (!product) return { success: false, error: '商品不存在' }

    const task = taskQueue.add('image_search', { params }, async () => {
      const result = await searchByImage(
        params.productId,
        params.imageUrl,
        product.maxSourceCost ?? 999
      )

      // 保存供应商，并标记是否符合成本要求
      const toSave: Supplier[] = result.suppliers.map(s => ({
        ...s,
        id:             nanoid(),
        productId:      params.productId,
        contactStatus:  'pending',
        isQualified:    product.maxSourceCost !== undefined && s.price <= product.maxSourceCost,
        ourTargetPrice: product.myTargetPrice ?? 0,
        maxCost:        product.maxSourceCost ?? 0,
        canJdExpress:   0 as const,
        createdAt:      Date.now(),
        updatedAt:      Date.now(),
      }))

      suppliers.upsertMany(toSave)
      products.updateStatus(params.productId, 'found')

      return { found: toSave.length, qualified: toSave.filter(s => s.isQualified).length }
    })

    return { success: true, data: { taskId: task.id } }
  })

  // 批量图搜（对所有 pending 商品）
  ipcMain.handle('supplier:batchImageSearch', (_e, productIds: string[]): IpcResponse<{ queued: number }> => {
    let queued = 0
    for (const productId of productIds) {
      const product = products.findById(productId)
      if (!product || !product.mainImage) continue

      taskQueue.add('image_search', { productId }, async () => {
        const result = await searchByImage(productId, product.mainImage, product.maxSourceCost ?? 999)

        const toSave: Supplier[] = result.suppliers.map(s => ({
          ...s,
          id:             nanoid(),
          productId,
          contactStatus:  'pending',
          isQualified:    product.maxSourceCost !== undefined && s.price <= product.maxSourceCost,
          ourTargetPrice: product.myTargetPrice ?? 0,
          maxCost:        product.maxSourceCost ?? 0,
          canJdExpress:   0 as const,
          createdAt:      Date.now(),
          updatedAt:      Date.now(),
        }))

        suppliers.upsertMany(toSave)
        products.updateStatus(productId, 'found')
        return { found: toSave.length }
      })
      queued++
    }
    return { success: true, data: { queued } }
  })

  // 发送询问消息
  ipcMain.handle('supplier:sendMessage', async (_e, supplierId: string, templateId?: string): Promise<IpcResponse> => {
    const supplier = suppliers.findById(supplierId)
    if (!supplier) return { success: false, error: '供应商不存在' }

    const product = products.findById(supplier.productId)
    const tpl = templateId
      ? db.prepare('SELECT * FROM message_templates WHERE id = ?').get(templateId) as { content: string } | undefined
      : msgTpls.findDefault()

    if (!tpl) return { success: false, error: '消息模板不存在' }

    const content = renderTemplate(tpl.content, {
      shopName:    supplier.shopName,
      productName: product?.title ?? '您的商品',
    })

    const result = await sendMessage({ supplierShopUrl: supplier.shopUrl, message: content })

    if (result.success) {
      suppliers.updateContactStatus(supplierId, 'contacted')
      // 记录消息
      db.prepare(`
        INSERT INTO messages (id, supplier_id, direction, content, template_id, sent_at)
        VALUES (?, ?, 'sent', ?, ?, ?)
      `).run(nanoid(), supplierId, content, templateId ?? null, Date.now())
    }

    return result
  })

  // 更新京东快递状态
  ipcMain.handle('supplier:updateJdExpress', (_e, supplierId: string, canJdExpress: 0 | 1 | 2, notes?: string): IpcResponse => {
    try {
      suppliers.updateJdExpress(supplierId, canJdExpress, notes)
      if (canJdExpress === 1) {
        suppliers.updateContactStatus(supplierId, 'qualified')
      }
      return { success: true }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  })

  // 供应商统计
  ipcMain.handle('supplier:count', (_e, opts: { isQualified?: boolean; contactStatus?: string }): IpcResponse<number> => {
    return { success: true, data: suppliers.count(opts) }
  })
}
