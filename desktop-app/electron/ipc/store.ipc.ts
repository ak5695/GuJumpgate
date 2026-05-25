import { ipcMain } from 'electron'
import type { AssignParams, IpcResponse, Store, Assignment } from '@shared/types'
import { getDb } from '../db'
import { createProductRepo } from '../db/repositories/product.repo'
import { createSupplierRepo } from '../db/repositories/supplier.repo'
import { createStoreRepo, createAssignmentRepo } from '../db/repositories/store.repo'
import { createTemplateRepo } from '../db/repositories/template.repo'
import { AssignmentEngine } from '../engine/assignment-engine'
import { getMiaoshouClient } from '../integrations/miaoshou/client'
import { taskQueue } from '../engine/task-queue'

export function registerStoreIpc(): void {
  const db = getDb()
  const products    = createProductRepo(db)
  const suppliersR  = createSupplierRepo(db)
  const storesR     = createStoreRepo(db)
  const assignR     = createAssignmentRepo(db)
  const templatesR  = createTemplateRepo(db)

  const engine = new AssignmentEngine({
    products,
    suppliers: suppliersR,
    stores:    storesR,
    assignments: assignR,
    templates:   templatesR,
  })

  // 获取所有店铺
  ipcMain.handle('store:list', (_e, status?: string): IpcResponse<Store[]> => {
    try {
      return { success: true, data: storesR.findAll(status) }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  })

  // 从妙手同步店铺
  ipcMain.handle('store:sync', async (): Promise<IpcResponse<{ synced: number }>> => {
    try {
      const client = getMiaoshouClient()
      const remoteStores = await client.getStores()

      for (const s of remoteStores) {
        storesR.upsert(s)
      }

      return { success: true, data: { synced: remoteStores.length } }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  })

  // 更新店铺配置（配额、标签等）
  ipcMain.handle('store:update', (_e, store: Store): IpcResponse => {
    try {
      storesR.upsert(store)
      return { success: true }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  })

  // 预览分配方案
  ipcMain.handle('assignment:preview', async (_e, params: AssignParams): Promise<IpcResponse> => {
    try {
      const preview = await engine.preview(params.productIds, params.strategy)
      return { success: true, data: preview }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  })

  // 执行分配
  ipcMain.handle('assignment:assign', async (_e, params: AssignParams): Promise<IpcResponse<{ count: number }>> => {
    try {
      const count = await engine.assign(params.productIds, params.strategy)
      return { success: true, data: { count } }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  })

  // 获取分配列表
  ipcMain.handle('assignment:list', (_e, status?: string): IpcResponse<Assignment[]> => {
    try {
      const data = assignR.findPending(50)
      return { success: true, data }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  })

  // 启动铺货流水线（推妙手）
  ipcMain.handle('assignment:publish', (): IpcResponse<{ taskId: string }> => {
    const task = taskQueue.add('list_product', {}, async (t) => {
      const pending = assignR.findPending(10) as (Assignment & {
        title: string
        carousel_images: string
        shop_miaoshou_id: string
        shop_name: string
        supplier_price: number
      })[]

      let done = 0
      for (const item of pending) {
        try {
          const client = getMiaoshouClient()
          const images = JSON.parse(item.carousel_images || '[]')

          const diversifiedTitle = engine.diversifyTitle(item.title, done)
          const miaoshouItemId = await client.createProduct(item.shop_miaoshou_id, {
            title:     diversifiedTitle,
            price:     item.ourPrice ?? 0,
            costPrice: item.supplier_price,
            images,
          })

          await client.publishToJD(miaoshouItemId, item.shop_miaoshou_id)

          assignR.updateStatus(item.id, 'listed', { miaoshouItemId })
          storesR.incrementDailyCount(item.storeId)
        } catch (err) {
          assignR.updateStatus(item.id, 'failed', { errorMsg: String(err) })
        }

        done++
        taskQueue.updateProgress(t.id, done, pending.length)
      }

      return { published: done }
    })

    return { success: true, data: { taskId: task.id } }
  })
}
