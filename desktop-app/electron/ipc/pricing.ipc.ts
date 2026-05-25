import { ipcMain } from 'electron'
import { nanoid } from 'nanoid'
import type { PricingTemplate, MessageTemplate, IpcResponse, ReversalResult } from '@shared/types'
import { getDb } from '../db'
import { createTemplateRepo, createMessageTemplateRepo } from '../db/repositories/template.repo'
import { pricingEngine } from '../engine/pricing-engine'

export function registerPricingIpc(): void {
  const db            = getDb()
  const templates     = createTemplateRepo(db)
  const msgTemplates  = createMessageTemplateRepo(db)

  // 获取所有加价模板
  ipcMain.handle('pricing:list', (): IpcResponse<PricingTemplate[]> => {
    try {
      return { success: true, data: templates.findAll() }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  })

  // 保存/更新加价模板
  ipcMain.handle('pricing:save', (_e, template: Partial<PricingTemplate> & { name: string }): IpcResponse<PricingTemplate> => {
    try {
      const now = Date.now()
      const tpl: PricingTemplate = {
        id:           template.id ?? nanoid(),
        name:         template.name,
        type:         template.type ?? 'custom',
        description:  template.description,
        hotThreshold: template.hotThreshold ?? 5000,
        tiers:        template.tiers ?? [],
        shippingAdd:  template.shippingAdd ?? 0,
        isDefault:    false,     // 用户创建的不能是默认
        createdAt:    template.createdAt ?? now,
        updatedAt:    now,
      }
      templates.upsert(tpl)
      return { success: true, data: tpl }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  })

  // 删除自定义模板
  ipcMain.handle('pricing:delete', (_e, id: string): IpcResponse => {
    try {
      templates.delete(id)
      return { success: true }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  })

  // 实时预览：反算最高来源价
  ipcMain.handle('pricing:reversal', (_e, params: {
    competitorPrice: number
    templateId: string
    priceRatio?: number
  }): IpcResponse<ReversalResult> => {
    try {
      const template = templates.findById(params.templateId)
      if (!template) return { success: false, error: '模板不存在' }

      const result = pricingEngine.calcMaxSourceCost(
        params.competitorPrice,
        template,
        params.priceRatio ?? 0.98
      )
      return { success: true, data: result }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  })

  // 消息模板
  ipcMain.handle('msgTemplate:list', (): IpcResponse<MessageTemplate[]> => {
    return { success: true, data: msgTemplates.findAll() }
  })

  ipcMain.handle('msgTemplate:save', (_e, tpl: Partial<MessageTemplate> & { name: string; content: string }): IpcResponse => {
    try {
      msgTemplates.upsert({
        id:        tpl.id ?? nanoid(),
        name:      tpl.name,
        content:   tpl.content,
        isDefault: tpl.isDefault ?? false,
        createdAt: tpl.createdAt ?? Date.now(),
      })
      return { success: true }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  })
}
