import { useState, useEffect, useCallback } from 'react'
import type { Product, PricingTemplate } from '@shared/types'

declare const window: Window & {
  api: {
    product: {
      list:    (o: unknown) => Promise<{ data: Product[] }>
      scrape:  (p: unknown) => Promise<{ success: boolean; error?: string; data?: { taskId: string } }>
    }
    supplier: {
      batchImageSearch: (ids: string[]) => Promise<{ success: boolean; data?: { queued: number } }>
    }
    pricing: {
      list: () => Promise<{ data: PricingTemplate[] }>
    }
  }
}

const JD_CATEGORIES = [
  { label: '手机',     id: '9987,653,655' },
  { label: '电脑',     id: '670,671,672'  },
  { label: '家用电器', id: '737,794,798'  },
  { label: '服饰',     id: '1315,1316,1320' },
  { label: '美妆',     id: '1320,1321,1322' },
  { label: '家居',     id: '6728,6742,6748' },
  { label: '运动户外', id: '6631,6632,6633' },
  { label: '食品',     id: '1713,1714,1715' },
]

export default function ProductFinder() {
  const [products, setProducts]       = useState<Product[]>([])
  const [templates, setTemplates]     = useState<PricingTemplate[]>([])
  const [loading, setLoading]         = useState(false)
  const [selected, setSelected]       = useState<Set<string>>(new Set())

  const [params, setParams] = useState({
    categoryId:      '670,671,672',
    customCategoryId:'',
    minMonthlySales: 1000,
    maxPages:        3,
    templateId:      '',
  })

  useEffect(() => {
    loadProducts()
    window.api.pricing.list().then(res => setTemplates(res.data ?? []))
  }, [])

  async function loadProducts() {
    const res = await window.api.product.list({ limit: 100 })
    setProducts(res.data ?? [])
  }

  async function handleScrape() {
    setLoading(true)
    const catId = params.customCategoryId || params.categoryId
    const res = await window.api.product.scrape({
      categoryId:      catId,
      minMonthlySales: params.minMonthlySales,
      maxPages:        params.maxPages,
      templateId:      params.templateId || undefined,
    })
    if (!res.success) alert('找品失败: ' + res.error)
    else {
      setTimeout(loadProducts, 2000)
    }
    setLoading(false)
  }

  async function handleBatchImageSearch() {
    const ids = selected.size > 0 ? [...selected] : products.filter(p => p.status === 'pending').map(p => p.id)
    if (ids.length === 0) return alert('没有待图搜的商品')
    const res = await window.api.supplier.batchImageSearch(ids)
    if (res.success) alert(`已加入图搜队列: ${res.data?.queued} 个商品`)
  }

  const toggleSelect = useCallback((id: string) => {
    setSelected(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }, [])

  const toggleAll = useCallback(() => {
    setSelected(prev => prev.size === products.length ? new Set() : new Set(products.map(p => p.id)))
  }, [products])

  return (
    <div className="space-y-4">
      {/* 找品参数面板 */}
      <div className="card p-5">
        <h2 className="text-sm font-semibold text-gray-700 mb-4">找品设置</h2>
        <div className="grid grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-gray-500 mb-1">选择类目</label>
            <select
              className="input"
              value={params.categoryId}
              onChange={e => setParams(p => ({ ...p, categoryId: e.target.value }))}
            >
              {JD_CATEGORIES.map(c => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">自定义类目ID</label>
            <input
              className="input"
              placeholder="如 670,671,672"
              value={params.customCategoryId}
              onChange={e => setParams(p => ({ ...p, customCategoryId: e.target.value }))}
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">最低月销量</label>
            <input
              type="number"
              className="input"
              value={params.minMonthlySales}
              onChange={e => setParams(p => ({ ...p, minMonthlySales: Number(e.target.value) }))}
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">抓取页数</label>
            <input
              type="number"
              min={1}
              max={20}
              className="input"
              value={params.maxPages}
              onChange={e => setParams(p => ({ ...p, maxPages: Number(e.target.value) }))}
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">指定加价模板（可选）</label>
            <select
              className="input"
              value={params.templateId}
              onChange={e => setParams(p => ({ ...p, templateId: e.target.value }))}
            >
              <option value="">自动选择（按月销量）</option>
              {templates.map(t => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
          <div className="flex items-end gap-2">
            <button
              className="btn-primary flex-1"
              onClick={handleScrape}
              disabled={loading}
            >
              {loading ? '找品中...' : '开始找品'}
            </button>
            <button className="btn-secondary flex-1" onClick={loadProducts}>刷新</button>
          </div>
        </div>
      </div>

      {/* 批量操作栏 */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-sm text-gray-500">共 {products.length} 个商品</span>
          {selected.size > 0 && (
            <span className="text-sm text-blue-600">已选 {selected.size} 个</span>
          )}
        </div>
        <div className="flex gap-2">
          <button className="btn-secondary text-sm" onClick={handleBatchImageSearch}>
            批量图搜 {selected.size > 0 ? `(${selected.size})` : '(全部待搜索)'}
          </button>
        </div>
      </div>

      {/* 商品列表 */}
      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              <th className="w-10 p-3">
                <input type="checkbox" onChange={toggleAll} checked={selected.size === products.length && products.length > 0} />
              </th>
              <th className="p-3 text-left text-xs font-medium text-gray-500">商品</th>
              <th className="p-3 text-right text-xs font-medium text-gray-500">竞品价</th>
              <th className="p-3 text-right text-xs font-medium text-gray-500">月销量</th>
              <th className="p-3 text-right text-xs font-medium text-gray-500">最高来源价</th>
              <th className="p-3 text-right text-xs font-medium text-gray-500">我方售价</th>
              <th className="p-3 text-center text-xs font-medium text-gray-500">类型</th>
              <th className="p-3 text-center text-xs font-medium text-gray-500">状态</th>
            </tr>
          </thead>
          <tbody>
            {products.map(p => (
              <tr key={p.id} className="table-row">
                <td className="p-3 text-center">
                  <input
                    type="checkbox"
                    checked={selected.has(p.id)}
                    onChange={() => toggleSelect(p.id)}
                  />
                </td>
                <td className="p-3">
                  <div className="flex items-center gap-3">
                    {p.mainImage && (
                      <img
                        src={p.mainImage}
                        alt=""
                        className="w-10 h-10 rounded object-cover bg-gray-100 flex-shrink-0"
                        onError={e => { (e.target as HTMLImageElement).style.display = 'none' }}
                      />
                    )}
                    <div className="min-w-0">
                      <p className="font-medium text-gray-800 truncate max-w-xs">{p.title}</p>
                      <p className="text-xs text-gray-400">SKU: {p.skuId}</p>
                    </div>
                  </div>
                </td>
                <td className="p-3 text-right font-medium text-gray-800">¥{p.price.toFixed(2)}</td>
                <td className="p-3 text-right text-gray-600">{p.monthlySales.toLocaleString()}</td>
                <td className="p-3 text-right">
                  {p.maxSourceCost ? (
                    <span className="text-green-700 font-medium">≤ ¥{p.maxSourceCost.toFixed(2)}</span>
                  ) : <span className="text-gray-300">-</span>}
                </td>
                <td className="p-3 text-right">
                  {p.myTargetPrice ? (
                    <span className="text-blue-700 font-medium">¥{p.myTargetPrice.toFixed(2)}</span>
                  ) : <span className="text-gray-300">-</span>}
                </td>
                <td className="p-3 text-center">
                  {p.productType === 'hot'
                    ? <span className="badge-hot">爆品</span>
                    : <span className="badge-normal">普通</span>
                  }
                </td>
                <td className="p-3 text-center">
                  <StatusBadge status={p.status} />
                </td>
              </tr>
            ))}
            {products.length === 0 && (
              <tr>
                <td colSpan={8} className="p-12 text-center text-gray-400 text-sm">
                  暂无商品，点击「开始找品」抓取数据
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function StatusBadge({ status }: { status: Product['status'] }) {
  const map = {
    pending:     { label: '待图搜', cls: 'badge-pending' },
    searching:   { label: '图搜中', cls: 'badge-pending' },
    found:       { label: '已找到', cls: 'badge-qualified' },
    no_supplier: { label: '无货源', cls: 'bg-gray-100 text-gray-500 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium' },
  }
  const { label, cls } = map[status] ?? map.pending
  return <span className={cls}>{label}</span>
}
