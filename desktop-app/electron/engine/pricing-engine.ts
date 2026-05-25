import type { PricingTemplate, PricingTier, ReversalResult } from '@shared/types'

export class PricingEngine {

  // 正算：来源价 → 京东售价
  calcJDPrice(sourcePrice: number, template: PricingTemplate): number {
    const tier = this.findTier(sourcePrice, template)
    if (!tier) throw new Error(`来源价 ¥${sourcePrice} 超出模板范围`)

    let price = sourcePrice * (tier.multiplier / 100) + tier.fixedAdd + template.shippingAdd
    price = this.handleDecimal(price, tier.decimalMode)

    if (tier.tailPrice !== undefined) {
      price = Math.floor(price) + tier.tailPrice
    }

    return Math.round(price * 100) / 100
  }

  // 反算：竞品京东价 → 1688最高可接受来源价
  calcMaxSourceCost(
    competitorPrice: number,
    template: PricingTemplate,
    myPriceRatio = 0.98
  ): ReversalResult {
    const myTargetPrice = Math.round(competitorPrice * myPriceRatio * 100) / 100

    for (let i = 0; i < template.tiers.length; i++) {
      const tier = template.tiers[i]
      // 反算：来源价 = (目标售价 - 固定加价 - 运费) / 倍率
      const maxSourceCost =
        (myTargetPrice - tier.fixedAdd - template.shippingAdd) / (tier.multiplier / 100)

      // 自洽性检验：反算出的来源价必须落在该档位区间内
      if (maxSourceCost >= tier.minSourcePrice && maxSourceCost < tier.maxSourcePrice) {
        const safeMaxCost = Math.floor(maxSourceCost * 100) / 100  // 保守向下取整
        return {
          competitorPrice,
          myTargetPrice,
          maxSourceCost: safeMaxCost,
          appliedTierIndex: i,
          marginAmount: Math.round((myTargetPrice - safeMaxCost - tier.fixedAdd) * 100) / 100,
          marginRate:   Math.round(((myTargetPrice - safeMaxCost) / myTargetPrice) * 10000) / 10000,
        }
      }
    }

    // 兜底：用最后一档
    const lastTier = template.tiers[template.tiers.length - 1]
    const maxSourceCost =
      Math.floor(((myTargetPrice - lastTier.fixedAdd - template.shippingAdd) / (lastTier.multiplier / 100)) * 100) / 100

    return {
      competitorPrice,
      myTargetPrice,
      maxSourceCost: Math.max(0, maxSourceCost),
      appliedTierIndex: template.tiers.length - 1,
      marginAmount: Math.round((myTargetPrice - maxSourceCost - lastTier.fixedAdd) * 100) / 100,
      marginRate:   Math.round(((myTargetPrice - maxSourceCost) / myTargetPrice) * 10000) / 10000,
    }
  }

  // 根据月销量自动选模板
  selectTemplate(monthlySales: number, templates: PricingTemplate[]): PricingTemplate {
    const hotTemplates    = templates.filter(t => t.type === 'hot'    && t.isDefault)
    const normalTemplates = templates.filter(t => t.type === 'normal' && t.isDefault)

    const hotTemplate    = hotTemplates[0]
    const normalTemplate = normalTemplates[0]

    if (!hotTemplate || !normalTemplate) {
      throw new Error('找不到默认加价模板，请检查模板配置')
    }

    return monthlySales >= hotTemplate.hotThreshold ? hotTemplate : normalTemplate
  }

  private findTier(sourcePrice: number, template: PricingTemplate): PricingTier | undefined {
    return template.tiers.find(
      t => sourcePrice >= t.minSourcePrice && sourcePrice < t.maxSourcePrice
    )
  }

  private handleDecimal(price: number, mode: PricingTier['decimalMode']): number {
    switch (mode) {
      case 'floor':  return Math.floor(price)
      case 'ceil':   return Math.ceil(price)
      case 'keep2':  return Math.round(price * 100) / 100
      case 'none':   return price
    }
  }
}

export const pricingEngine = new PricingEngine()
