import { useState, useEffect, useCallback } from 'react'
import type { Product, PricingTemplate } from '@shared/types'
import { JD_CATEGORY_TREE } from '@/data/jd-categories'
import type { JdCategoryL1, JdCategoryL2, JdCategoryL3 } from '@/data/jd-categories'

export default function ProductFinder() {
  const [products, setProducts]   = useState<Product[]>([])
  const [templates, setTemplates] = useState<PricingTemplate[]>([])
  const [loading, setLoading]     = useState(false)
  const [selected, setSelected]   = useState<Set<string>>(new Set())

  // 三级联动状态
  const [l1, setL1] = useState<JdCategoryL1 | null>(null)
  const [l2, setL2] = useState<JdCategoryL2 | null>(null)
  const [l3, setL3] = useState<JdCategoryL3 | null>(null)

  const [params, setParams] = useState({
    customCatPath:   '',
    minMonthlySales: 1000,
    maxPages:        3,
    templateId:      '',
  })

  // 当前有效的 catPath
  const catPath = params.customCatPath || l3?.catPath || ''
  const catLabel = l3
    ? `${l1?.name} / ${l2?.name} / ${l3.name}`
    : params.customCatPath
      ? `自定义 ${params.customCatPath}`
      : '请选择类目'

  useEffect(() => {
    loadProducts()
    window.api.pricing.list().then(res => setTemplates(res.data ?? []))
  }, [])

  // 切换一级时清空二三级
  function handleL1Change(id: string) {
    const found = JD_CATEGORY_TREE.find(c => c.id === id) ?? null
    setL1(found)
    setL2(null)
    setL3(null)
  }

  function handleL2Change(id: string) {
    const found = l1?.children.find(c => c.id === id) ?? null
    setL2(found)
    setL3(null)
  }

  function handleL3Change(id: string) {
    const found = l2?.children.find(c => c.id === id) ?? null
    setL3(found)
  }

  async function loadProducts() {
    const res = await window.api.product.list({ limit: 200 })
    setProducts(res.data ?? [])
  }

  async function handleScrape() {
    if (!catPath) return alert('请先选择类目')
    setLoading(true)
    const res = await window.api.product.scrape({
      categoryId:      catPath,
      minMonthlySales: params.minMonthlySales,
      maxPages:        params.maxPages,
      templateId:      params.templateId || undefined,
    })
    setLoading(false)
    if (!res.success) alert('找品失败: ' + res.error)
    else setTimeout(loadProducts, 3000)
  }

  async function handleBatchImageSearch() {
    const ids = selected.size > 0
      ? [...selected]
      : products.filter(p => p.status === 'pending').map(p => p.id)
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
    setSelected(prev =>
      prev.size === products.length ? new Set() : new Set(products.map(p => p.id))
    )
  }, [products])

  const pendingCount = products.filter(p => p.status === 'pending').length
  const foundCount   = products.filter(p => p.status === 'found').length

  return (
    <div className="space-y-4">
      {/* 找品参数 */}
      <div className="card p-5">
        <h2 className="text-sm font-semibold text-gray-700 mb-4">找品设置</h2>

        {/* 三级联动类目选择 */}
        <div className="mb-4">
          <label className="block text-xs text-gray-500 mb-2">选择类目（三级联动）</label>
          <div className="grid grid-cols-3 gap-2">
            {/* 一级 */}
            <select
              className="input"
              value={l1?.id ?? ''}
              onChange={e => handleL1Change(e.target.value)}
            >
              <option value="">-- 一级类目 --</option>
              {JD_CATEGORY_TREE.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>

            {/* 二级 */}
            <select
              className="input"
              value={l2?.id ?? ''}
              onChange={e => handleL2Change(e.target.value)}
              disabled={!l1}
            >
              <option value="">-- 二级类目 --</option>
              {(l1?.children ?? []).map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>

            {/* 三级 */}
            <select
              className="input"
              value={l3?.id ?? ''}
              onChange={e => handleL3Change(e.target.value)}
              disabled={!l2}
            >
              <option value="">-- 三级类目 --</option>
              {(l2?.children ?? []).map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          {/* 当前选中路径 */}
          {catPath && (
            <div className="mt-2 flex items-center gap-2">
              <span className="text-xs text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg">
                {catLabel}
              </span>
              <span className="text-xs text-gray-400">catPath: {catPath}</span>
            </div>
          )}

          {/* 自定义 catPath（高级用户） */}
          <div className="mt-2 flex items-center gap-2">
            <span className="text-xs text-gray-400 flex-shrink-0">或手动输入 catPath：</span>
            <input
              className="input flex-1 text-xs"
              placeholder="如 12218,12221,13561"
              value={params.customCatPath}
              onChange={e => setParams(p => ({ ...p, customCatPath: e.target.value }))}
            />
          </div>
        </div>

        {/* 其他参数 */}
        <div className="grid grid-cols-4 gap-3">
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
              type="number" min={1} max={20}
              className="input"
              value={params.maxPages}
              onChange={e => setParams(p => ({ ...p, maxPages: Number(e.target.value) }))}
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">加价模板（可选）</label>
            <select
              className="input"
              value={params.templateId}
              onChange={e => setParams(p => ({ ...p, templateId: e.target.value }))}
            >
              <option value="">自动（按月销量判断）</option>
              {templates.map(t => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
          <div className="flex items-end gap-2">
            <button
              className="btn-primary flex-1"
              onClick={handleScrape}
              disabled={loading || !catPath}
            >
              {loading ? '找品中...' : '开始找品'}
            </button>
            <button className="btn-secondary" onClick={loadProducts}>刷新</button>
          </div>
        </div>
      </div>

      {/* 批量操作栏 */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <span className="text-sm text-gray-500">共 {products.length} 个商品</span>
          <span className="text-xs text-yellow-600 bg-yellow-50 px-2 py-0.5 rounded-full">
            待图搜 {pendingCount}
          </span>
          <span className="text-xs text-green-700 bg-green-50 px-2 py-0.5 rounded-full">
            已找到货源 {foundCount}
          </span>
          {selected.size > 0 && (
            <span className="text-xs text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">
              已选 {selected.size} 个
            </span>
          )}
        </div>
        <button className="btn-secondary text-sm" onClick={handleBatchImageSearch}>
          {selected.size > 0 ? `图搜已选 (${selected.size})` : `图搜全部待搜索 (${pendingCount})`}
        </button>
      </div>

      {/* 商品列表 */}
      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              <th className="w-10 p-3">
                <input
                  type="checkbox"
                  onChange={toggleAll}
                  checked={selected.size > 0 && selected.size === products.length}
                />
              </th>
              <th className="p-3 text-left text-xs font-medium text-gray-500">商品</th>
              <th className="p-3 text-right text-xs font-medium text-gray-500">竞品价</th>
              <th className="p-3 text-right text-xs font-medium text-gray-500">月销量</th>
              <th className="p-3 text-right text-xs font-medium text-gray-500 whitespace-nowrap">最高来源价</th>
              <th className="p-3 text-right text-xs font-medium text-gray-500 whitespace-nowrap">我方售价</th>
              <th className="p-3 text-center text-xs font-medium text-gray-500">类型</th>
              <th className="p-3 text-center text-xs font-medium text-gray-500">状态</th>
            </tr>
          </thead>
          <tbody>
            {products.map(p => (
              <ProductRow
                key={p.id}
                product={p}
                selected={selected.has(p.id)}
                onToggle={toggleSelect}
              />
            ))}
            {products.length === 0 && (
              <tr>
                <td colSpan={8} className="p-12 text-center text-gray-400 text-sm">
                  暂无商品，选择类目后点击「开始找品」
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function ProductRow({ product: p, selected, onToggle }: {
  product: Product
  selected: boolean
  onToggle: (id: string) => void
}) {
  return (
    <tr className="table-row">
      <td className="p-3 text-center">
        <input type="checkbox" checked={selected} onChange={() => onToggle(p.id)} />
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
            <a
              href={p.detailUrl}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-gray-800 hover:text-blue-600 truncate max-w-xs block"
              title={p.title}
            >
              {p.title}
            </a>
            <p className="text-xs text-gray-400">SKU: {p.skuId}</p>
          </div>
        </div>
      </td>
      <td className="p-3 text-right font-medium text-gray-800">¥{p.price.toFixed(2)}</td>
      <td className="p-3 text-right text-gray-600">{p.monthlySales.toLocaleString()}</td>
      <td className="p-3 text-right">
        {p.maxSourceCost != null
          ? <span className="text-green-700 font-medium">≤ ¥{p.maxSourceCost.toFixed(2)}</span>
          : <span className="text-gray-300">-</span>
        }
      </td>
      <td className="p-3 text-right">
        {p.myTargetPrice != null
          ? <span className="text-blue-700 font-medium">¥{p.myTargetPrice.toFixed(2)}</span>
          : <span className="text-gray-300">-</span>
        }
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
  )
}

function StatusBadge({ status }: { status: Product['status'] }) {
  const map: Record<Product['status'], { label: string; cls: string }> = {
    pending:     { label: '待图搜', cls: 'badge-pending' },
    searching:   { label: '图搜中', cls: 'badge-pending' },
    found:       { label: '已找到', cls: 'badge-qualified' },
    no_supplier: { label: '无货源', cls: 'bg-gray-100 text-gray-500 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium' },
  }
  const { label, cls } = map[status] ?? map.pending
  return <span className={cls}>{label}</span>
}
