import type {
  Product, Supplier, Store, Assignment, PricingTemplate, ReversalResult,
  MessageTemplate, Task, AccountConfig, DashboardStats,
  ScrapeParams, ImageSearchParams, AssignParams, AssignStrategy,
  IpcResponse
} from '@shared/types'

interface Api {
  auth: {
    list:              () => Promise<IpcResponse<AccountConfig[]>>
    openLogin:         (platform: 'jd' | '1688') => Promise<IpcResponse>
    checkLogin:        (platform: 'jd' | '1688') => Promise<IpcResponse<boolean>>
    logout:            (platform: 'jd' | '1688') => Promise<IpcResponse>
    saveMiaoshou:      (config: { appKey: string; appSecret: string; baseUrl: string }) => Promise<IpcResponse>
    getMiaoshouConfig: () => Promise<IpcResponse<{ appKey: string; appSecret: string; baseUrl: string } | null>>
  }
  product: {
    list:         (opts: { status?: string; productType?: string; limit?: number; offset?: number }) => Promise<IpcResponse<Product[]>>
    scrape:       (params: ScrapeParams) => Promise<IpcResponse<{ taskId: string }>>
    fetchImages:  (skuId: string) => Promise<IpcResponse<{ mainImage: string; carouselImages: string[]; variantImages: string[] }>>
    updateStatus: (id: string, status: Product['status']) => Promise<IpcResponse>
    count:        (status?: string) => Promise<IpcResponse<number>>
  }
  supplier: {
    list:             (opts: { productId?: string; qualified?: boolean; limit?: number; offset?: number }) => Promise<IpcResponse<Supplier[]>>
    imageSearch:      (params: ImageSearchParams) => Promise<IpcResponse<{ taskId: string }>>
    batchImageSearch: (productIds: string[]) => Promise<IpcResponse<{ queued: number }>>
    sendMessage:      (supplierId: string, templateId?: string) => Promise<IpcResponse>
    updateJdExpress:  (supplierId: string, value: 0 | 1 | 2, notes?: string) => Promise<IpcResponse>
    count:            (opts: { isQualified?: boolean; contactStatus?: string }) => Promise<IpcResponse<number>>
  }
  store: {
    list:   (status?: string) => Promise<IpcResponse<Store[]>>
    sync:   () => Promise<IpcResponse<{ synced: number }>>
    update: (store: Store) => Promise<IpcResponse>
  }
  assignment: {
    preview: (params: AssignParams) => Promise<IpcResponse<Array<{ productId: string; productTitle: string; storeName: string; storeId: string; supplierName: string; supplierPrice: number; ourPrice: number; maxCost: number }>>>
    assign:  (params: AssignParams) => Promise<IpcResponse<{ count: number }>>
    list:    (status?: string) => Promise<IpcResponse<Assignment[]>>
    publish: () => Promise<IpcResponse<{ taskId: string }>>
  }
  pricing: {
    list:     () => Promise<IpcResponse<PricingTemplate[]>>
    save:     (template: Partial<PricingTemplate> & { name: string }) => Promise<IpcResponse<PricingTemplate>>
    delete:   (id: string) => Promise<IpcResponse>
    reversal: (params: { competitorPrice: number; templateId: string; priceRatio?: number }) => Promise<IpcResponse<ReversalResult>>
  }
  msgTemplate: {
    list: () => Promise<IpcResponse<MessageTemplate[]>>
    save: (template: Partial<MessageTemplate> & { name: string; content: string }) => Promise<IpcResponse>
  }
  task: {
    list:   () => Promise<IpcResponse<Task[]>>
    pause:  () => Promise<IpcResponse>
    resume: () => Promise<IpcResponse>
    clear:  () => Promise<IpcResponse>
  }
  dashboard: {
    stats: () => Promise<IpcResponse<DashboardStats>>
  }
  on:  (channel: string, fn: (...args: unknown[]) => void) => void
  off: (channel: string, fn: (...args: unknown[]) => void) => void
}

declare global {
  interface Window {
    api: Api
  }
}

export {}
