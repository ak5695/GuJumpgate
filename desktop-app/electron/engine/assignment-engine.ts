import { nanoid } from 'nanoid'
import type { AssignStrategy, Assignment } from '@shared/types'
import type { createStoreRepo, createAssignmentRepo } from '../db/repositories/store.repo'
import type { createProductRepo } from '../db/repositories/product.repo'
import type { createSupplierRepo } from '../db/repositories/supplier.repo'
import type { createTemplateRepo } from '../db/repositories/template.repo'
import { pricingEngine } from './pricing-engine'

interface Repos {
  products:    ReturnType<typeof createProductRepo>
  suppliers:   ReturnType<typeof createSupplierRepo>
  stores:      ReturnType<typeof createStoreRepo>
  assignments: ReturnType<typeof createAssignmentRepo>
  templates:   ReturnType<typeof createTemplateRepo>
}

export interface AssignPreviewItem {
  productId:    string
  productTitle: string
  storeName:    string
  storeId:      string
  supplierName: string
  supplierPrice: number
  ourPrice:     number
  maxCost:      number
}

export class AssignmentEngine {
  constructor(private repos: Repos) {}

  // 预览：不写库，只返回分配方案
  async preview(productIds: string[], strategy: AssignStrategy): Promise<AssignPreviewItem[]> {
    const result: AssignPreviewItem[] = []

    for (const productId of productIds) {
      const product = this.repos.products.findById(productId)
      if (!product) continue

      const alreadyAssigned = this.repos.assignments.getAssignedStoreIds(productId)
      const store = this.repos.stores.findAvailableStore(alreadyAssigned, strategy)
      if (!store) continue

      const suppliers = this.repos.suppliers.findByProduct(productId)
      const qualified = suppliers.find(s => s.isQualified)

      result.push({
        productId,
        productTitle:  product.title,
        storeName:     store.shopName,
        storeId:       store.id,
        supplierName:  qualified?.shopName ?? '未绑定货源',
        supplierPrice: qualified?.price ?? 0,
        ourPrice:      product.myTargetPrice ?? 0,
        maxCost:       product.maxSourceCost ?? 0,
      })
    }

    return result
  }

  // 执行分配：写入 assignments 表
  async assign(productIds: string[], strategy: AssignStrategy): Promise<number> {
    let count = 0

    for (const productId of productIds) {
      const product = this.repos.products.findById(productId)
      if (!product) continue

      const alreadyAssigned = this.repos.assignments.getAssignedStoreIds(productId)
      const store = this.repos.stores.findAvailableStore(alreadyAssigned, strategy)
      if (!store) continue

      // 找最优货源（价格最低且符合要求的供应商）
      const suppliers = this.repos.suppliers.findByProduct(productId)
      const bestSupplier = suppliers
        .filter(s => s.isQualified && s.price <= (product.maxSourceCost ?? Infinity))
        .sort((a, b) => a.price - b.price)[0]

      const assignment: Assignment = {
        id:          nanoid(),
        productId,
        storeId:     store.id,
        supplierId:  bestSupplier?.id,
        status:      'pending',
        ourPrice:    product.myTargetPrice,
        createdAt:   Date.now(),
      }

      this.repos.assignments.create(assignment)
      count++
    }

    return count
  }

  // 标题多样化（防京东查重）
  diversifyTitle(originalTitle: string, index: number): string {
    const prefixes = ['', '【优选】', '【精品】', '【热销】', '【正品】', '【好货】']
    const prefix = prefixes[index % prefixes.length]
    return prefix + originalTitle
  }
}
