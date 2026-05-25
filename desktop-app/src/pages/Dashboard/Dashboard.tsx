import { useEffect, useState } from 'react'
import type { DashboardStats } from '@shared/types'

declare const window: Window & { api: { dashboard: { stats: () => Promise<{ data: DashboardStats }> } } }

const STAT_CARDS = [
  { key: 'todayScraped',       label: '今日找品',     color: 'blue',   icon: '🔍' },
  { key: 'totalProducts',      label: '商品总数',     color: 'indigo', icon: '📦' },
  { key: 'qualifiedSuppliers', label: '合格供应商',   color: 'green',  icon: '✅' },
  { key: 'pendingMessages',    label: '待联系',       color: 'yellow', icon: '💬' },
  { key: 'pendingAssignments', label: '待铺货',       color: 'orange', icon: '📋' },
  { key: 'todayListed',        label: '今日已铺',     color: 'purple', icon: '🏪' },
  { key: 'runningTasks',       label: '运行任务',     color: 'gray',   icon: '⚙️' },
  { key: 'totalSuppliers',     label: '供应商总数',   color: 'teal',   icon: '🏭' },
] as const

const colorMap: Record<string, string> = {
  blue:   'bg-blue-50 text-blue-700 border-blue-100',
  indigo: 'bg-indigo-50 text-indigo-700 border-indigo-100',
  green:  'bg-green-50 text-green-700 border-green-100',
  yellow: 'bg-yellow-50 text-yellow-700 border-yellow-100',
  orange: 'bg-orange-50 text-orange-700 border-orange-100',
  purple: 'bg-purple-50 text-purple-700 border-purple-100',
  gray:   'bg-gray-50 text-gray-700 border-gray-100',
  teal:   'bg-teal-50 text-teal-700 border-teal-100',
}

export default function Dashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    window.api.dashboard.stats().then(res => {
      setStats(res.data ?? null)
      setLoading(false)
    })

    const timer = setInterval(() => {
      window.api.dashboard.stats().then(res => setStats(res.data ?? null))
    }, 10000)

    return () => clearInterval(timer)
  }, [])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-400 text-sm">加载中...</div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-4 gap-4">
        {STAT_CARDS.map(card => {
          const value = stats?.[card.key] ?? 0
          const colors = colorMap[card.color]
          return (
            <div key={card.key} className={`card p-5 border ${colors}`}>
              <div className="flex items-center justify-between mb-3">
                <span className="text-2xl">{card.icon}</span>
                <span className="text-2xl font-bold">{value.toLocaleString()}</span>
              </div>
              <p className="text-sm font-medium opacity-80">{card.label}</p>
            </div>
          )
        })}
      </div>

      <div className="card p-6">
        <h2 className="text-sm font-semibold text-gray-700 mb-4">快速操作</h2>
        <div className="grid grid-cols-3 gap-3">
          <QuickAction href="/products" icon="🔍" title="开始找品" desc="按类目抓取高销量竞品" />
          <QuickAction href="/suppliers" icon="🏭" title="批量图搜" desc="对找到的商品图搜1688" />
          <QuickAction href="/stores" icon="🏪" title="铺货管理" desc="分配商品到各店铺" />
        </div>
      </div>
    </div>
  )
}

function QuickAction({ href, icon, title, desc }: { href: string; icon: string; title: string; desc: string }) {
  return (
    <a
      href={`#${href}`}
      className="flex items-start gap-3 p-4 rounded-xl border border-gray-100 hover:border-blue-200 hover:bg-blue-50 transition-all group"
    >
      <span className="text-2xl">{icon}</span>
      <div>
        <p className="text-sm font-semibold text-gray-800 group-hover:text-blue-700">{title}</p>
        <p className="text-xs text-gray-500 mt-0.5">{desc}</p>
      </div>
    </a>
  )
}
