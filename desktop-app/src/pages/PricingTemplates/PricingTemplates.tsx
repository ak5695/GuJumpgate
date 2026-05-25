import { useState, useEffect } from 'react'
import type { PricingTemplate, PricingTier, ReversalResult } from '@shared/types'
import { nanoid } from 'nanoid'

declare const window: Window & {
  api: {
    pricing: {
      list:     () => Promise<{ data: PricingTemplate[] }>
      save:     (t: unknown) => Promise<{ success: boolean; error?: string; data?: PricingTemplate }>
      delete:   (id: string) => Promise<{ success: boolean }>
      reversal: (p: unknown) => Promise<{ success: boolean; data?: ReversalResult; error?: string }>
    }
  }
}

const DEFAULT_TIER: PricingTier = {
  minSourcePrice: 0,
  maxSourcePrice: 999999999,
  multiplier:     150,
  fixedAdd:       3,
  decimalMode:    'floor',
}

export default function PricingTemplates() {
  const [templates, setTemplates]   = useState<PricingTemplate[]>([])
  const [editing, setEditing]       = useState<PricingTemplate | null>(null)
  const [preview, setPreview]       = useState<{ price: number; templateId: string; result: ReversalResult | null }>({
    price: 100, templateId: '', result: null,
  })

  useEffect(() => { load() }, [])

  async function load() {
    const res = await window.api.pricing.list()
    const data = res.data ?? []
    setTemplates(data)
    if (!preview.templateId && data.length > 0) {
      setPreview(p => ({ ...p, templateId: data[0].id }))
    }
  }

  async function handleSave() {
    if (!editing) return
    const res = await window.api.pricing.save(editing)
    if (!res.success) return alert('保存失败: ' + res.error)
    setEditing(null)
    await load()
  }

  async function handleDelete(id: string) {
    if (!confirm('确定删除此模板？')) return
    await window.api.pricing.delete(id)
    await load()
  }

  async function handlePreview() {
    if (!preview.templateId) return
    const res = await window.api.pricing.reversal({
      competitorPrice: preview.price,
      templateId:      preview.templateId,
      priceRatio:      0.98,
    })
    if (res.success) setPreview(p => ({ ...p, result: res.data ?? null }))
  }

  function addTier() {
    if (!editing) return
    const last = editing.tiers[editing.tiers.length - 1]
    const newMin = last ? last.maxSourcePrice : 0
    setEditing({
      ...editing,
      tiers: [...editing.tiers, { ...DEFAULT_TIER, minSourcePrice: newMin, maxSourcePrice: 999999999 }],
    })
  }

  function updateTier(idx: number, key: keyof PricingTier, value: unknown) {
    if (!editing) return
    const tiers = editing.tiers.map((t, i) => i === idx ? { ...t, [key]: value } : t)
    setEditing({ ...editing, tiers })
  }

  function removeTier(idx: number) {
    if (!editing) return
    setEditing({ ...editing, tiers: editing.tiers.filter((_, i) => i !== idx) })
  }

  return (
    <div className="space-y-4">
      {/* 价格预览计算器 */}
      <div className="card p-5">
        <h2 className="text-sm font-semibold text-gray-700 mb-4">反算预览</h2>
        <div className="flex items-end gap-3">
          <div>
            <label className="block text-xs text-gray-500 mb-1">竞品价格</label>
            <input
              type="number"
              className="input w-32"
              value={preview.price}
              onChange={e => setPreview(p => ({ ...p, price: Number(e.target.value) }))}
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">使用模板</label>
            <select
              className="input w-48"
              value={preview.templateId}
              onChange={e => setPreview(p => ({ ...p, templateId: e.target.value }))}
            >
              {templates.map(t => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
          <button className="btn-primary" onClick={handlePreview}>计算</button>
          {preview.result && (
            <div className="flex gap-6 ml-4 p-3 bg-blue-50 rounded-lg">
              <Stat label="我方售价"    value={`¥${preview.result.myTargetPrice.toFixed(2)}`}  color="blue" />
              <Stat label="1688最高来源价" value={`¥${preview.result.maxSourceCost.toFixed(2)}`} color="green" />
              <Stat label="利润率"      value={`${(preview.result.marginRate * 100).toFixed(1)}%`} color="purple" />
            </div>
          )}
        </div>
      </div>

      {/* 模板列表 */}
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-gray-700">所有模板</h2>
        <button
          className="btn-primary text-sm"
          onClick={() => setEditing({
            id: nanoid(), name: '新建模板', type: 'custom',
            hotThreshold: 5000, tiers: [{ ...DEFAULT_TIER }],
            shippingAdd: 0, isDefault: false, createdAt: Date.now(), updatedAt: Date.now(),
          })}
        >
          + 新建模板
        </button>
      </div>

      <div className="grid grid-cols-2 gap-4">
        {templates.map(t => (
          <div key={t.id} className={`card p-5 ${t.isDefault ? 'border-blue-200' : ''}`}>
            <div className="flex items-start justify-between mb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold text-gray-800">{t.name}</h3>
                  {t.isDefault && <span className="badge-qualified text-xs">默认</span>}
                  <span className={`text-xs px-2 py-0.5 rounded-full ${t.type === 'hot' ? 'badge-hot' : t.type === 'normal' ? 'badge-normal' : 'bg-gray-100 text-gray-600'}`}>
                    {t.type === 'hot' ? '爆品' : t.type === 'normal' ? '非爆品' : '自定义'}
                  </span>
                </div>
                {t.description && <p className="text-xs text-gray-400 mt-0.5">{t.description}</p>}
              </div>
              <div className="flex gap-2">
                <button className="btn-secondary text-xs py-1 px-2" onClick={() => setEditing({ ...t, tiers: [...t.tiers] })}>
                  编辑
                </button>
                {!t.isDefault && (
                  <button className="btn-danger text-xs py-1 px-2" onClick={() => handleDelete(t.id)}>
                    删除
                  </button>
                )}
              </div>
            </div>
            <div className="space-y-1.5">
              {t.tiers.map((tier, i) => (
                <div key={i} className="flex items-center gap-2 text-xs text-gray-600 bg-gray-50 rounded px-2.5 py-1.5">
                  <span className="text-gray-400">第{i + 1}档</span>
                  <span>¥{tier.minSourcePrice} ~ ¥{tier.maxSourcePrice === 999999999 ? '∞' : tier.maxSourcePrice}</span>
                  <span className="text-gray-400">→</span>
                  <span className="font-medium text-blue-700">×{tier.multiplier}% + ¥{tier.fixedAdd}</span>
                </div>
              ))}
            </div>
            {t.shippingAdd > 0 && (
              <p className="text-xs text-gray-400 mt-2">来源不包邮加 ¥{t.shippingAdd}</p>
            )}
          </div>
        ))}
      </div>

      {/* 编辑弹窗 */}
      {editing && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="card w-[640px] max-h-[80vh] overflow-y-auto p-6">
            <h2 className="font-semibold text-gray-800 mb-5">
              {editing.id && templates.find(t => t.id === editing.id) ? '编辑模板' : '新建模板'}
            </h2>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-gray-500 mb-1">模板名称</label>
                  <input className="input" value={editing.name} onChange={e => setEditing({ ...editing, name: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">爆品月销阈值</label>
                  <input type="number" className="input" value={editing.hotThreshold}
                    onChange={e => setEditing({ ...editing, hotThreshold: Number(e.target.value) })} />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">不包邮加价（元）</label>
                  <input type="number" className="input" value={editing.shippingAdd}
                    onChange={e => setEditing({ ...editing, shippingAdd: Number(e.target.value) })} />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-medium text-gray-700">阶梯档位</label>
                  <button className="text-xs text-blue-600 hover:underline" onClick={addTier}>+ 添加档位</button>
                </div>
                <div className="space-y-2">
                  {editing.tiers.map((tier, i) => (
                    <div key={i} className="grid grid-cols-6 gap-2 items-center bg-gray-50 rounded-lg p-2.5">
                      <div className="col-span-1">
                        <label className="block text-xs text-gray-400 mb-0.5">下限 ¥</label>
                        <input type="number" className="input text-xs py-1" value={tier.minSourcePrice}
                          onChange={e => updateTier(i, 'minSourcePrice', Number(e.target.value))} />
                      </div>
                      <div className="col-span-1">
                        <label className="block text-xs text-gray-400 mb-0.5">上限 ¥</label>
                        <input type="number" className="input text-xs py-1" value={tier.maxSourcePrice === 999999999 ? '' : tier.maxSourcePrice}
                          placeholder="∞"
                          onChange={e => updateTier(i, 'maxSourcePrice', e.target.value ? Number(e.target.value) : 999999999)} />
                      </div>
                      <div className="col-span-1">
                        <label className="block text-xs text-gray-400 mb-0.5">倍率 %</label>
                        <input type="number" className="input text-xs py-1" value={tier.multiplier}
                          onChange={e => updateTier(i, 'multiplier', Number(e.target.value))} />
                      </div>
                      <div className="col-span-1">
                        <label className="block text-xs text-gray-400 mb-0.5">加价 ¥</label>
                        <input type="number" className="input text-xs py-1" value={tier.fixedAdd}
                          onChange={e => updateTier(i, 'fixedAdd', Number(e.target.value))} />
                      </div>
                      <div className="col-span-1">
                        <label className="block text-xs text-gray-400 mb-0.5">小数处理</label>
                        <select className="input text-xs py-1" value={tier.decimalMode}
                          onChange={e => updateTier(i, 'decimalMode', e.target.value)}>
                          <option value="none">不处理</option>
                          <option value="floor">不保留</option>
                          <option value="keep2">保留2位</option>
                          <option value="ceil">向上取整</option>
                        </select>
                      </div>
                      <div className="col-span-1 flex justify-end">
                        <button onClick={() => removeTier(i)} className="text-red-400 hover:text-red-600 text-lg leading-none mt-3">×</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-6">
              <button className="btn-secondary" onClick={() => setEditing(null)}>取消</button>
              <button className="btn-primary" onClick={handleSave}>保存模板</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function Stat({ label, value, color }: { label: string; value: string; color: string }) {
  const colors: Record<string, string> = {
    blue:   'text-blue-700',
    green:  'text-green-700',
    purple: 'text-purple-700',
  }
  return (
    <div className="text-center">
      <p className={`text-base font-bold ${colors[color]}`}>{value}</p>
      <p className="text-xs text-gray-500">{label}</p>
    </div>
  )
}
