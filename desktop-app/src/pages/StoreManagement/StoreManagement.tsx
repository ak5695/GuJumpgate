import { useState, useEffect } from 'react'
import type { Store, AssignStrategy } from '@shared/types'

declare const window: Window & {
  api: {
    store: {
      list:   (s?: string) => Promise<{ data: Store[] }>
      sync:   () => Promise<{ success: boolean; data?: { synced: number }; error?: string }>
      update: (s: unknown) => Promise<{ success: boolean }>
    }
    assignment: {
      preview: (p: unknown) => Promise<{ success: boolean; data?: unknown[] }>
      assign:  (p: unknown) => Promise<{ success: boolean; data?: { count: number } }>
      list:    () => Promise<{ data: unknown[] }>
      publish: () => Promise<{ success: boolean; data?: { taskId: string } }>
    }
    product: {
      list: (o: unknown) => Promise<{ data: Array<{ id: string; title: string; status: string }> }>
    }
  }
}

const STRATEGIES: { value: AssignStrategy; label: string; desc: string }[] = [
  { value: 'least_listed',  label: '今日最少', desc: '优先分配给今天铺货最少的店' },
  { value: 'round_robin',   label: '轮询均衡', desc: '按累计铺货量均衡分配' },
  { value: 'random',        label: '随机分配', desc: '完全随机选择店铺' },
  { value: 'category_match',label: '类目匹配', desc: '按店铺类目标签匹配商品' },
]

export default function StoreManagement() {
  const [stores, setStores]         = useState<Store[]>([])
  const [strategy, setStrategy]     = useState<AssignStrategy>('least_listed')
  const [preview, setPreview]       = useState<unknown[]>([])
  const [syncing, setSyncing]       = useState(false)
  const [assigning, setAssigning]   = useState(false)
  const [publishing, setPublishing] = useState(false)

  useEffect(() => { loadStores() }, [])

  async function loadStores() {
    const res = await window.api.store.list()
    setStores(res.data ?? [])
  }

  async function handleSync() {
    setSyncing(true)
    const res = await window.api.store.sync()
    if (!res.success) alert('同步失败: ' + res.error)
    else {
      alert(`同步成功: ${res.data?.synced} 个店铺`)
      await loadStores()
    }
    setSyncing(false)
  }

  async function handlePreview() {
    setAssigning(true)
    const products = await window.api.product.list({ status: 'found', limit: 50 })
    const ids = (products.data ?? []).map(p => p.id)
    if (ids.length === 0) { setAssigning(false); return alert('没有已找到货源的商品') }

    const res = await window.api.assignment.preview({ productIds: ids, strategy })
    setPreview(res.data ?? [])
    setAssigning(false)
  }

  async function handleAssign() {
    if (!confirm(`确认按「${STRATEGIES.find(s => s.value === strategy)?.label}」策略分配铺货任务？`)) return
    setAssigning(true)
    const products = await window.api.product.list({ status: 'found', limit: 200 })
    const ids = (products.data ?? []).map(p => p.id)

    const res = await window.api.assignment.assign({ productIds: ids, strategy })
    if (!res.success) alert('分配失败')
    else alert(`成功分配 ${res.data?.count} 个铺货任务`)
    setPreview([])
    setAssigning(false)
  }

  async function handlePublish() {
    if (!confirm('确认推送待铺货任务到妙手？')) return
    setPublishing(true)
    const res = await window.api.assignment.publish()
    if (!res.success) alert('铺货失败，请检查妙手配置')
    else alert('铺货任务已启动，请在任务栏查看进度')
    setPublishing(false)
  }

  const activeStores  = stores.filter(s => s.status === 'active')
  const totalQuota    = activeStores.reduce((s, store) => s + store.dailyQuota, 0)
  const totalToday    = activeStores.reduce((s, store) => s + store.todayListedCount, 0)
  const totalListed   = activeStores.reduce((s, store) => s + store.listedCount, 0)

  return (
    <div className="space-y-4">
      {/* 统计概览 */}
      <div className="grid grid-cols-4 gap-4">
        <StatCard icon="🏪" label="活跃店铺" value={activeStores.length} />
        <StatCard icon="📋" label="今日配额" value={totalQuota} />
        <StatCard icon="✅" label="今日已铺" value={totalToday} />
        <StatCard icon="📦" label="累计铺货" value={totalListed} />
      </div>

      {/* 操作栏 */}
      <div className="card p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-gray-700">分配策略</h2>
          <button
            className="btn-secondary text-sm"
            onClick={handleSync}
            disabled={syncing}
          >
            {syncing ? '同步中...' : '从妙手同步店铺'}
          </button>
        </div>

        <div className="grid grid-cols-4 gap-3 mb-4">
          {STRATEGIES.map(s => (
            <button
              key={s.value}
              onClick={() => setStrategy(s.value)}
              className={`p-3 rounded-xl border text-left transition-all ${
                strategy === s.value
                  ? 'border-blue-500 bg-blue-50'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <p className="font-medium text-sm text-gray-800">{s.label}</p>
              <p className="text-xs text-gray-500 mt-0.5">{s.desc}</p>
            </button>
          ))}
        </div>

        <div className="flex gap-3">
          <button className="btn-secondary" onClick={handlePreview} disabled={assigning}>
            {assigning ? '预览中...' : '预览分配方案'}
          </button>
          <button className="btn-primary" onClick={handleAssign} disabled={assigning}>
            执行分配
          </button>
          <button
            className="btn-primary bg-green-600 hover:bg-green-700"
            onClick={handlePublish}
            disabled={publishing}
          >
            {publishing ? '铺货中...' : '推送到妙手铺货'}
          </button>
        </div>
      </div>

      {/* 分配预览 */}
      {preview.length > 0 && (
        <div className="card overflow-hidden">
          <div className="p-4 border-b border-gray-100">
            <h3 className="text-sm font-semibold text-gray-700">分配预览（{preview.length} 个）</h3>
          </div>
          <table className="w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="p-3 text-left text-xs font-medium text-gray-500">商品</th>
                <th className="p-3 text-left text-xs font-medium text-gray-500">分配到</th>
                <th className="p-3 text-right text-xs font-medium text-gray-500">货源价</th>
                <th className="p-3 text-right text-xs font-medium text-gray-500">我方售价</th>
              </tr>
            </thead>
            <tbody>
              {(preview as Array<{ productTitle: string; storeName: string; supplierPrice: number; ourPrice: number }>).map((item, i) => (
                <tr key={i} className="table-row">
                  <td className="p-3 text-gray-800 max-w-xs truncate">{item.productTitle}</td>
                  <td className="p-3 text-gray-600">{item.storeName}</td>
                  <td className="p-3 text-right text-green-700 font-medium">¥{item.supplierPrice?.toFixed(2) ?? '-'}</td>
                  <td className="p-3 text-right text-blue-700 font-medium">¥{item.ourPrice?.toFixed(2) ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 店铺列表 */}
      <div className="card overflow-hidden">
        <div className="p-4 border-b border-gray-100">
          <h3 className="text-sm font-semibold text-gray-700">店铺列表</h3>
        </div>
        <table className="w-full text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="p-3 text-left text-xs font-medium text-gray-500">店铺名</th>
              <th className="p-3 text-center text-xs font-medium text-gray-500">今日已铺/配额</th>
              <th className="p-3 text-right text-xs font-medium text-gray-500">累计铺货</th>
              <th className="p-3 text-center text-xs font-medium text-gray-500">状态</th>
            </tr>
          </thead>
          <tbody>
            {stores.map(s => (
              <tr key={s.id} className="table-row">
                <td className="p-3 font-medium text-gray-800">{s.shopName}</td>
                <td className="p-3 text-center">
                  <div className="flex items-center justify-center gap-2">
                    <span className="text-gray-800">{s.todayListedCount}</span>
                    <span className="text-gray-400">/</span>
                    <span className="text-gray-500">{s.dailyQuota}</span>
                    <div className="w-24 bg-gray-100 rounded-full h-1.5">
                      <div
                        className="bg-blue-500 h-1.5 rounded-full"
                        style={{ width: `${Math.min(100, (s.todayListedCount / s.dailyQuota) * 100)}%` }}
                      />
                    </div>
                  </div>
                </td>
                <td className="p-3 text-right text-gray-600">{s.listedCount.toLocaleString()}</td>
                <td className="p-3 text-center">
                  <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                    s.status === 'active'  ? 'bg-green-100 text-green-700' :
                    s.status === 'paused'  ? 'bg-yellow-100 text-yellow-700' :
                    'bg-red-100 text-red-600'
                  }`}>
                    {s.status === 'active' ? '活跃' : s.status === 'paused' ? '暂停' : '异常'}
                  </span>
                </td>
              </tr>
            ))}
            {stores.length === 0 && (
              <tr>
                <td colSpan={4} className="p-10 text-center text-gray-400 text-sm">
                  暂无店铺，请先在设置中配置妙手并同步
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function StatCard({ icon, label, value }: { icon: string; label: string; value: number }) {
  return (
    <div className="card p-4 flex items-center gap-3">
      <span className="text-2xl">{icon}</span>
      <div>
        <p className="text-xl font-bold text-gray-800">{value.toLocaleString()}</p>
        <p className="text-xs text-gray-500">{label}</p>
      </div>
    </div>
  )
}
