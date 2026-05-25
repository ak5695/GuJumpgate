import type Database from 'better-sqlite3'
import type { Product } from '@shared/types'

function rowToProduct(row: Record<string, unknown>): Product {
  return {
    id:             row.id as string,
    platform:       row.platform as 'jd',
    skuId:          row.sku_id as string,
    spuId:          row.spu_id as string | undefined,
    title:          row.title as string,
    price:          row.price as number,
    monthlySales:   row.monthly_sales as number,
    productType:    row.product_type as 'hot' | 'normal',
    mainImage:      row.main_image as string,
    carouselImages: JSON.parse((row.carousel_images as string) || '[]'),
    category:       row.category as string,
    categoryId:     row.category_id as string,
    shopName:       row.shop_name as string | undefined,
    detailUrl:      row.detail_url as string,
    templateId:     row.template_id as string | undefined,
    maxSourceCost:  row.max_source_cost as number | undefined,
    myTargetPrice:  row.my_target_price as number | undefined,
    status:         row.status as Product['status'],
    createdAt:      row.created_at as number,
    updatedAt:      row.updated_at as number,
  }
}

export function createProductRepo(db: Database.Database) {
  const insert = db.prepare(`
    INSERT OR REPLACE INTO products
      (id, platform, sku_id, spu_id, title, price, monthly_sales, product_type,
       main_image, carousel_images, category, category_id, shop_name, detail_url,
       template_id, max_source_cost, my_target_price, status, created_at, updated_at)
    VALUES
      (@id, @platform, @skuId, @spuId, @title, @price, @monthlySales, @productType,
       @mainImage, @carouselImages, @category, @categoryId, @shopName, @detailUrl,
       @templateId, @maxSourceCost, @myTargetPrice, @status, @createdAt, @updatedAt)
  `)

  const upsertMany = db.transaction((products: Product[]) => {
    for (const p of products) {
      insert.run({
        ...p,
        carouselImages: JSON.stringify(p.carouselImages),
      })
    }
  })

  return {
    upsertMany,

    upsert(p: Product): void {
      insert.run({ ...p, carouselImages: JSON.stringify(p.carouselImages) })
    },

    findById(id: string): Product | undefined {
      const row = db.prepare('SELECT * FROM products WHERE id = ?').get(id)
      return row ? rowToProduct(row as Record<string, unknown>) : undefined
    },

    findAll(opts: {
      status?: string
      productType?: string
      categoryId?: string
      limit?: number
      offset?: number
    } = {}): Product[] {
      const conditions: string[] = []
      const params: unknown[] = []

      if (opts.status) { conditions.push('status = ?'); params.push(opts.status) }
      if (opts.productType) { conditions.push('product_type = ?'); params.push(opts.productType) }
      if (opts.categoryId) { conditions.push('category_id = ?'); params.push(opts.categoryId) }

      const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
      const limit  = opts.limit  ? `LIMIT ${opts.limit}`   : 'LIMIT 100'
      const offset = opts.offset ? `OFFSET ${opts.offset}` : ''

      const rows = db.prepare(`
        SELECT * FROM products ${where} ORDER BY monthly_sales DESC ${limit} ${offset}
      `).all(...params)

      return (rows as Record<string, unknown>[]).map(rowToProduct)
    },

    updateStatus(id: string, status: Product['status']): void {
      db.prepare('UPDATE products SET status = ?, updated_at = ? WHERE id = ?')
        .run(status, Date.now(), id)
    },

    updateCostInfo(id: string, maxSourceCost: number, myTargetPrice: number, templateId: string): void {
      db.prepare(`
        UPDATE products
        SET max_source_cost = ?, my_target_price = ?, template_id = ?, updated_at = ?
        WHERE id = ?
      `).run(maxSourceCost, myTargetPrice, templateId, Date.now(), id)
    },

    count(status?: string): number {
      if (status) {
        const row = db.prepare('SELECT COUNT(*) as n FROM products WHERE status = ?').get(status)
        return (row as { n: number }).n
      }
      const row = db.prepare('SELECT COUNT(*) as n FROM products').get()
      return (row as { n: number }).n
    },
  }
}
