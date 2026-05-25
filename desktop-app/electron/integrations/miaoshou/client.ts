import { createHash } from 'crypto'
import type { Store } from '@shared/types'

export interface MiaoshouConfig {
  appKey:  string
  appSecret: string
  baseUrl: string
}

export interface ProductPayload {
  title:         string
  price:         number
  costPrice?:    number
  images:        string[]
  description?:  string
  categoryId?:   string
  skuList?:      Array<{ name: string; price: number; stock: number }>
}

export class MiaoshouClient {
  constructor(private config: MiaoshouConfig) {}

  // 获取所有授权店铺
  async getStores(): Promise<Store[]> {
    const res = await this.call<{ list: Record<string, unknown>[] }>('shop/list', {})
    return (res.list ?? []).map(s => ({
      id:               String(s.shopId ?? s.id ?? ''),
      miaoshouId:       String(s.shopId ?? s.id ?? ''),
      shopName:         String(s.shopName ?? s.name ?? ''),
      platform:         'jd' as const,
      categoryTags:     [],
      dailyQuota:       20,
      listedCount:      0,
      todayListedCount: 0,
      status:           'active' as const,
      createdAt:        Date.now(),
    }))
  }

  // 创建商品草稿
  async createProduct(shopId: string, payload: ProductPayload): Promise<string> {
    const res = await this.call<{ itemId: string }>('item/add', {
      shopId,
      title:     payload.title,
      price:     Math.round(payload.price * 100),   // 转为分
      costPrice: payload.costPrice ? Math.round(payload.costPrice * 100) : undefined,
      images:    payload.images,
      description: payload.description,
      categoryId: payload.categoryId,
      skuList:   payload.skuList,
    })
    return res.itemId
  }

  // 发布到京东
  async publishToJD(itemId: string, shopId: string): Promise<void> {
    await this.call('item/publish', { itemId, shopId })
  }

  // 查询发布状态
  async getPublishStatus(itemId: string): Promise<'pending' | 'published' | 'failed'> {
    const res = await this.call<{ status: string }>('item/getStatus', { itemId })
    const statusMap: Record<string, 'pending' | 'published' | 'failed'> = {
      '0': 'pending',
      '1': 'published',
      '2': 'failed',
    }
    return statusMap[res.status] ?? 'pending'
  }

  // 同步妙手价格模板
  async syncPricingTemplate(template: {
    name: string
    tiers: Array<{ minPrice: number; maxPrice: number; ratio: number; fixedAmount: number }>
  }): Promise<void> {
    await this.call('pricing/saveTemplate', {
      templateName: template.name,
      useJDTieredPrice: true,
      tiers: template.tiers,
    })
  }

  private async call<T = Record<string, unknown>>(method: string, params: object): Promise<T> {
    const timestamp = Date.now().toString()
    const sign = this.buildSign(method, params, timestamp)

    const response = await fetch(`${this.config.baseUrl}/api/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        appKey:    this.config.appKey,
        timestamp,
        sign,
        ...params,
      }),
    })

    if (!response.ok) {
      throw new Error(`妙手API错误 [${method}]: HTTP ${response.status}`)
    }

    const json = await response.json()
    if (json.code !== 0 && json.code !== '0' && json.success !== true) {
      throw new Error(`妙手API错误 [${method}]: ${json.msg ?? json.message ?? '未知错误'}`)
    }

    return (json.data ?? json) as T
  }

  private buildSign(method: string, params: object, timestamp: string): string {
    const sortedParams = Object.entries(params)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${JSON.stringify(v)}`)
      .join('&')

    const str = `${method}&${timestamp}&${sortedParams}&${this.config.appSecret}`
    return createHash('md5').update(str).digest('hex').toUpperCase()
  }
}

let _client: MiaoshouClient | null = null

export function getMiaoshouClient(config?: MiaoshouConfig): MiaoshouClient {
  if (config) {
    _client = new MiaoshouClient(config)
  }
  if (!_client) throw new Error('妙手客户端未配置，请先在设置中填写 AppKey 和 AppSecret')
  return _client
}
