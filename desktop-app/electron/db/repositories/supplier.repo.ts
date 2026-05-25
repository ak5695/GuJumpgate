import type Database from 'better-sqlite3'
import type { Supplier } from '@shared/types'

function rowToSupplier(row: Record<string, unknown>): Supplier {
  return {
    id:               row.id as string,
    productId:        row.product_id as string,
    shopName:         row.shop_name as string,
    shopUrl:          row.shop_url as string,
    itemUrl:          row.item_url as string,
    price:            row.price as number,
    moq:              row.moq as string,
    imageMatchScore:  row.image_match_score as number | undefined,
    canJdExpress:     row.can_jd_express as 0 | 1 | 2,
    contactStatus:    row.contact_status as Supplier['contactStatus'],
    isQualified:      Boolean(row.is_qualified),
    ourTargetPrice:   row.our_target_price as number,
    maxCost:          row.max_cost as number,
    supplierImage:    row.supplier_image as string | undefined,
    notes:            row.notes as string | undefined,
    createdAt:        row.created_at as number,
    updatedAt:        row.updated_at as number,
  }
}

export function createSupplierRepo(db: Database.Database) {
  const insert = db.prepare(`
    INSERT OR REPLACE INTO suppliers
      (id, product_id, shop_name, shop_url, item_url, price, moq, image_match_score,
       can_jd_express, contact_status, is_qualified, our_target_price, max_cost,
       supplier_image, notes, created_at, updated_at)
    VALUES
      (@id, @productId, @shopName, @shopUrl, @itemUrl, @price, @moq, @imageMatchScore,
       @canJdExpress, @contactStatus, @isQualified, @ourTargetPrice, @maxCost,
       @supplierImage, @notes, @createdAt, @updatedAt)
  `)

  return {
    upsert(s: Supplier): void {
      insert.run({ ...s, isQualified: s.isQualified ? 1 : 0 })
    },

    upsertMany: db.transaction((suppliers: Supplier[]) => {
      for (const s of suppliers) {
        insert.run({ ...s, isQualified: s.isQualified ? 1 : 0 })
      }
    }),

    findById(id: string): Supplier | undefined {
      const row = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(id)
      return row ? rowToSupplier(row as Record<string, unknown>) : undefined
    },

    findByProduct(productId: string): Supplier[] {
      const rows = db.prepare(
        'SELECT * FROM suppliers WHERE product_id = ? ORDER BY price ASC'
      ).all(productId)
      return (rows as Record<string, unknown>[]).map(rowToSupplier)
    },

    findAll(opts: { limit?: number; offset?: number } = {}): Supplier[] {
      const rows = db.prepare(`
        SELECT * FROM suppliers ORDER BY created_at DESC LIMIT ? OFFSET ?
      `).all(opts.limit ?? 100, opts.offset ?? 0)
      return (rows as Record<string, unknown>[]).map(rowToSupplier)
    },

    findQualified(opts: { limit?: number; offset?: number } = {}): Supplier[] {
      const rows = db.prepare(`
        SELECT s.*, p.title as product_title
        FROM suppliers s
        JOIN products p ON p.id = s.product_id
        WHERE s.is_qualified = 1
        ORDER BY s.created_at DESC
        LIMIT ? OFFSET ?
      `).all(opts.limit ?? 50, opts.offset ?? 0)
      return (rows as Record<string, unknown>[]).map(rowToSupplier)
    },

    findPendingContact(limit = 20): Supplier[] {
      const rows = db.prepare(`
        SELECT * FROM suppliers
        WHERE contact_status = 'pending' AND is_qualified = 1
        ORDER BY created_at ASC
        LIMIT ?
      `).all(limit)
      return (rows as Record<string, unknown>[]).map(rowToSupplier)
    },

    updateContactStatus(id: string, status: Supplier['contactStatus']): void {
      db.prepare(`
        UPDATE suppliers SET contact_status = ?, updated_at = ? WHERE id = ?
      `).run(status, Date.now(), id)
    },

    updateJdExpress(id: string, canJdExpress: 0 | 1 | 2, notes?: string): void {
      db.prepare(`
        UPDATE suppliers SET can_jd_express = ?, notes = ?, updated_at = ? WHERE id = ?
      `).run(canJdExpress, notes ?? null, Date.now(), id)
    },

    count(opts: { isQualified?: boolean; contactStatus?: string } = {}): number {
      const conditions: string[] = []
      const params: unknown[] = []
      if (opts.isQualified !== undefined) {
        conditions.push('is_qualified = ?')
        params.push(opts.isQualified ? 1 : 0)
      }
      if (opts.contactStatus) {
        conditions.push('contact_status = ?')
        params.push(opts.contactStatus)
      }
      const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
      const row = db.prepare(`SELECT COUNT(*) as n FROM suppliers ${where}`).get(...params)
      return (row as { n: number }).n
    },
  }
}
