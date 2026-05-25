import type Database from 'better-sqlite3'
import type { Store, Assignment, AssignStrategy } from '@shared/types'

function rowToStore(row: Record<string, unknown>): Store {
  return {
    id:               row.id as string,
    miaoshouId:       row.miaoshou_id as string,
    shopName:         row.shop_name as string,
    platform:         row.platform as 'jd',
    categoryTags:     JSON.parse((row.category_tags as string) || '[]'),
    dailyQuota:       row.daily_quota as number,
    listedCount:      row.listed_count as number,
    todayListedCount: (row.today_listed as number) ?? 0,   // 由 LEFT JOIN daily_quota_log 计算
    status:           row.status as Store['status'],
    createdAt:        row.created_at as number,
  }
}

export function createStoreRepo(db: Database.Database) {
  return {
    upsert(s: Omit<Store, 'todayListedCount'>): void {
      db.prepare(`
        INSERT INTO stores
          (id, miaoshou_id, shop_name, platform, category_tags, daily_quota, listed_count, status, created_at)
        VALUES (@id, @miaoshouId, @shopName, @platform, @categoryTags, @dailyQuota, @listedCount, @status, @createdAt)
        ON CONFLICT(id) DO UPDATE SET
          shop_name     = excluded.shop_name,
          category_tags = excluded.category_tags,
          daily_quota   = excluded.daily_quota,
          status        = excluded.status
          -- listed_count 和 miaoshou_id 不覆盖，保留现有值
      `).run({ ...s, categoryTags: JSON.stringify(s.categoryTags) })
    },

    findAll(status?: string): Store[] {
      const rows = status
        ? db.prepare(`
            SELECT s.*, COALESCE(dql.count, 0) as today_listed
            FROM stores s
            LEFT JOIN daily_quota_log dql ON dql.store_id = s.id AND dql.date = date('now')
            WHERE s.status = ?
            ORDER BY s.shop_name
          `).all(status)
        : db.prepare(`
            SELECT s.*, COALESCE(dql.count, 0) as today_listed
            FROM stores s
            LEFT JOIN daily_quota_log dql ON dql.store_id = s.id AND dql.date = date('now')
            ORDER BY s.shop_name
          `).all()
      return (rows as Record<string, unknown>[]).map(rowToStore)
    },

    // 找一个有配额、未分配过该商品的店铺
    findAvailableStore(excludeStoreIds: string[], strategy: AssignStrategy): Store | undefined {
      const excludePlaceholders = excludeStoreIds.length
        ? `AND s.id NOT IN (${excludeStoreIds.map(() => '?').join(',')})`
        : ''

      const orderBy = {
        least_listed:   'today_listed ASC, s.listed_count ASC',
        round_robin:    's.listed_count ASC',
        category_match: 'today_listed ASC',
        random:         'RANDOM()',
      }[strategy]

      const row = db.prepare(`
        SELECT s.*, COALESCE(dql.count, 0) as today_listed
        FROM stores s
        LEFT JOIN daily_quota_log dql ON dql.store_id = s.id AND dql.date = date('now')
        WHERE s.status = 'active'
          AND COALESCE(dql.count, 0) < s.daily_quota
          ${excludePlaceholders}
        ORDER BY ${orderBy}
        LIMIT 1
      `).get(...excludeStoreIds)

      return row ? rowToStore(row as Record<string, unknown>) : undefined
    },

    incrementDailyCount(storeId: string): void {
      db.prepare(`
        INSERT INTO daily_quota_log (store_id, date, count) VALUES (?, date('now'), 1)
        ON CONFLICT(store_id, date) DO UPDATE SET count = count + 1
      `).run(storeId)
      db.prepare(`UPDATE stores SET listed_count = listed_count + 1 WHERE id = ?`).run(storeId)
    },

    updateStatus(id: string, status: Store['status']): void {
      db.prepare(`UPDATE stores SET status = ? WHERE id = ?`).run(status, id)
    },
  }
}

export function createAssignmentRepo(db: Database.Database) {
  return {
    create(a: Assignment): void {
      db.prepare(`
        INSERT OR IGNORE INTO assignments
          (id, product_id, store_id, supplier_id, status, our_price, created_at)
        VALUES (@id, @productId, @storeId, @supplierId, @status, @ourPrice, @createdAt)
      `).run(a)
    },

    findPending(limit = 10): Assignment[] {
      return db.prepare(`
        SELECT a.*, p.title, p.main_image, p.carousel_images,
               s.miaoshou_id as shop_miaoshou_id, s.shop_name,
               sup.price as supplier_price, sup.shop_url as supplier_shop_url
        FROM assignments a
        JOIN products p  ON p.id = a.product_id
        JOIN stores s    ON s.id = a.store_id
        LEFT JOIN suppliers sup ON sup.id = a.supplier_id
        WHERE a.status = 'pending'
        ORDER BY a.created_at ASC
        LIMIT ?
      `).all(limit) as Assignment[]
    },

    updateStatus(id: string, status: Assignment['status'], extra: {
      miaoshouItemId?: string
      errorMsg?: string
    } = {}): void {
      db.prepare(`
        UPDATE assignments
        SET status = ?, miaoshou_item_id = ?, error_msg = ?,
            listed_at = CASE WHEN ? = 'listed' THEN ? ELSE listed_at END
        WHERE id = ?
      `).run(
        status,
        extra.miaoshouItemId ?? null,
        extra.errorMsg ?? null,
        status, Date.now(),
        id
      )
    },

    getAssignedStoreIds(productId: string): string[] {
      const rows = db.prepare(
        'SELECT store_id FROM assignments WHERE product_id = ?'
      ).all(productId)
      return (rows as { store_id: string }[]).map(r => r.store_id)
    },

    count(status?: string): number {
      const row = status
        ? db.prepare('SELECT COUNT(*) as n FROM assignments WHERE status = ?').get(status)
        : db.prepare('SELECT COUNT(*) as n FROM assignments').get()
      return (row as { n: number }).n
    },
  }
}
