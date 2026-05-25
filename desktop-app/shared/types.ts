// ─── 加价模板 ───────────────────────────────────────────────

export interface PricingTier {
  minSourcePrice: number
  maxSourcePrice: number
  multiplier: number              // 倍率，如 150 = ×150%
  fixedAdd: number                // 固定加价（元）
  tailPrice?: number              // 尾数，如 0.9
  decimalMode: 'none' | 'keep2' | 'floor' | 'ceil'
}

export interface PricingTemplate {
  id: string
  name: string
  type: 'hot' | 'normal' | 'custom'
  description?: string
  hotThreshold: number            // 爆品销量阈值
  tiers: PricingTier[]
  shippingAdd: number
  isDefault: boolean
  createdAt: number
  updatedAt: number
}

export interface ReversalResult {
  competitorPrice: number
  myTargetPrice: number
  maxSourceCost: number
  appliedTierIndex: number
  marginAmount: number
  marginRate: number
}

// ─── 商品 ────────────────────────────────────────────────────

export type ProductType = 'hot' | 'normal'

export interface Product {
  id: string
  platform: 'jd'
  skuId: string
  spuId?: string
  title: string
  price: number
  monthlySales: number
  productType: ProductType
  mainImage: string
  carouselImages: string[]        // JSON 存储
  category: string
  categoryId: string
  shopName?: string
  detailUrl: string
  templateId?: string             // 绑定的加价模板
  maxSourceCost?: number          // 反算出的最高来源价
  myTargetPrice?: number          // 反算出的目标售价
  status: 'pending' | 'searching' | 'found' | 'no_supplier'
  createdAt: number
  updatedAt: number
}

// ─── 供应商 ──────────────────────────────────────────────────

export interface Supplier {
  id: string
  productId: string
  shopName: string
  shopUrl: string
  itemUrl: string
  price: number
  moq: string
  imageMatchScore?: number
  canJdExpress: 0 | 1 | 2         // 0=未知 1=可以 2=不行
  contactStatus: 'pending' | 'contacted' | 'replied' | 'qualified' | 'rejected'
  isQualified: boolean
  ourTargetPrice: number
  maxCost: number
  supplierImage?: string
  notes?: string
  createdAt: number
  updatedAt: number
}

// ─── 店铺 ────────────────────────────────────────────────────

export interface Store {
  id: string
  miaoshouId: string
  shopName: string
  platform: 'jd'
  categoryTags: string[]          // JSON 存储
  dailyQuota: number
  listedCount: number
  todayListedCount: number
  status: 'active' | 'paused' | 'error'
  createdAt: number
}

// ─── 铺货分配 ────────────────────────────────────────────────

export type AssignStrategy = 'least_listed' | 'round_robin' | 'category_match' | 'random'

export interface Assignment {
  id: string
  productId: string
  storeId: string
  supplierId?: string
  status: 'pending' | 'publishing' | 'listed' | 'failed'
  miaoshouItemId?: string
  ourPrice?: number
  errorMsg?: string
  listedAt?: number
  createdAt: number
}

// ─── 消息 ────────────────────────────────────────────────────

export interface MessageTemplate {
  id: string
  name: string
  content: string                 // 支持 {{shopName}} {{productName}} 变量
  isDefault: boolean
  createdAt: number
}

export interface Message {
  id: string
  supplierId: string
  direction: 'sent' | 'received'
  content: string
  templateId?: string
  sentAt: number
  replyContent?: string
  repliedAt?: number
}

// ─── 任务 ────────────────────────────────────────────────────

export type TaskType =
  | 'scrape_category'
  | 'image_search'
  | 'send_message'
  | 'list_product'
  | 'sync_stores'

export type TaskStatus = 'pending' | 'running' | 'done' | 'error' | 'cancelled'

export interface Task {
  id: string
  type: TaskType
  status: TaskStatus
  progress: number                // 0-100
  total: number
  current: number
  payload: Record<string, unknown>
  result?: Record<string, unknown>
  errorMsg?: string
  createdAt: number
  completedAt?: number
}

// ─── 账号配置 ────────────────────────────────────────────────

export interface AccountConfig {
  id: string
  platform: 'jd' | '1688' | 'miaoshou'
  name: string
  isLoggedIn: boolean
  lastLoginAt?: number
  cookieExpireAt?: number
}

export interface MiaoshouConfig {
  appKey: string
  appSecret: string
  baseUrl: string
}

// ─── IPC 通信协议 ────────────────────────────────────────────

export interface IpcResponse<T = unknown> {
  success: boolean
  data?: T
  error?: string
}

// 找品参数
export interface ScrapeParams {
  categoryId: string
  minMonthlySales: number
  maxPages: number
  templateId?: string
}

// 图搜参数
export interface ImageSearchParams {
  productId: string
  imageUrl: string
}

// 铺货分配参数
export interface AssignParams {
  productIds: string[]
  strategy: AssignStrategy
  preview?: boolean
}

// 仪表板统计
export interface DashboardStats {
  todayScraped: number
  totalProducts: number
  totalSuppliers: number
  qualifiedSuppliers: number
  pendingMessages: number
  pendingAssignments: number
  todayListed: number
  runningTasks: number
}
