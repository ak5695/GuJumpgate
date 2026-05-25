import type Database from 'better-sqlite3'
import type { PricingTemplate, MessageTemplate } from '@shared/types'

function rowToTemplate(row: Record<string, unknown>): PricingTemplate {
  return {
    id:           row.id as string,
    name:         row.name as string,
    type:         row.type as PricingTemplate['type'],
    description:  row.description as string | undefined,
    hotThreshold: row.hot_threshold as number,
    tiers:        JSON.parse(row.tiers as string),
    shippingAdd:  row.shipping_add as number,
    isDefault:    Boolean(row.is_default),
    createdAt:    row.created_at as number,
    updatedAt:    row.updated_at as number,
  }
}

export function createTemplateRepo(db: Database.Database) {
  return {
    findAll(): PricingTemplate[] {
      const rows = db.prepare('SELECT * FROM pricing_templates ORDER BY is_default DESC, created_at ASC').all()
      return (rows as Record<string, unknown>[]).map(rowToTemplate)
    },

    findById(id: string): PricingTemplate | undefined {
      const row = db.prepare('SELECT * FROM pricing_templates WHERE id = ?').get(id)
      return row ? rowToTemplate(row as Record<string, unknown>) : undefined
    },

    findDefault(type: 'hot' | 'normal'): PricingTemplate | undefined {
      const row = db.prepare(
        'SELECT * FROM pricing_templates WHERE type = ? AND is_default = 1'
      ).get(type)
      return row ? rowToTemplate(row as Record<string, unknown>) : undefined
    },

    upsert(t: PricingTemplate): void {
      db.prepare(`
        INSERT OR REPLACE INTO pricing_templates
          (id, name, type, description, hot_threshold, tiers, shipping_add, is_default, created_at, updated_at)
        VALUES (@id, @name, @type, @description, @hotThreshold, @tiers, @shippingAdd, @isDefault, @createdAt, @updatedAt)
      `).run({
        ...t,
        tiers:     JSON.stringify(t.tiers),
        isDefault: t.isDefault ? 1 : 0,
      })
    },

    delete(id: string): void {
      db.prepare('DELETE FROM pricing_templates WHERE id = ? AND is_default = 0').run(id)
    },
  }
}

export function createMessageTemplateRepo(db: Database.Database) {
  return {
    findAll(): MessageTemplate[] {
      return db.prepare('SELECT * FROM message_templates ORDER BY is_default DESC').all() as MessageTemplate[]
    },

    findDefault(): MessageTemplate | undefined {
      return db.prepare('SELECT * FROM message_templates WHERE is_default = 1 LIMIT 1').get() as MessageTemplate | undefined
    },

    upsert(t: MessageTemplate): void {
      db.prepare(`
        INSERT OR REPLACE INTO message_templates (id, name, content, is_default, created_at)
        VALUES (@id, @name, @content, @isDefault, @createdAt)
      `).run({ ...t, isDefault: t.isDefault ? 1 : 0 })
    },
  }
}
