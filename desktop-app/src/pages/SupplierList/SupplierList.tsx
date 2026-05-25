import { useState, useEffect } from 'react'
import type { Supplier } from '@shared/types'

declare const window: Window & {
  api: {
    supplier: {
      list:            (o: unknown) => Promise<{ data: Supplier[] }>
      sendMessage:     (id: string, tpl?: string) => Promise<{ success: boolean; error?: string }>
      updateJdExpress: (id: string, v: number, n?: string) => Promise<{ success: boolean }>
    }
  }
}

const CONTACT_STATUS_LABELS: Record<string, string> = {
  pending:   '未联系',
  contacted: '已联系',
  replied:   '已回复',
  qualified: '已确认',
  rejected:  '不可用',
}

export default function SupplierList() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [filter, setFilter]       = useState<'all' | 'qualified' | 'pending'>('all')
  const [loading, setLoading]     = useState(false)
  const [sending, setSending]     = useState<string | null>(null)

  useEffect(() => { load() }, [filter])

  async function load() {
    setLoading(true)
    const opts = filter === 'qualified' ? { qualified: true } : filter === 'pending' ? { qualified: true } : {}
    const res = await window.api.supplier.list(opts)
    setSuppliers(res.data ?? [])
    setLoading(false)
  }

  async function handleSendMessage(id: string) {
    setSending(id)
    const res = await window.api.supplier.sendMessage(id)
    if (!res.success) alert('发送失败: ' + res.error)
    else {
      await load()
    }
    setSending(null)
  }

  async function handleJdExpress(id: string, value: 0 | 1 | 2) {
    await window.api.supplier.updateJdExpress(id, value)
    await load()
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex gap-2">
          {(['all', 'qualified', 'pending'] as const).map(f => (
            <button
              key={f}
              className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all ${
                filter === f ? 'bg-blue-600 text-white' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
              }`}
              onClick={() => setFilter(f)}
            >
              {{ all: '全部', qualified: '合格供应商', pending: '待联系' }[f]}
            </button>
          ))}
        </div>
        <span className="text-sm text-gray-500">{suppliers.length} 个供应商</span>
      </div>

      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              <th className="p-3 text-left text-xs font-medium text-gray-500">供应商</th>
              <th className="p-3 text-right text-xs font-medium text-gray-500">报价</th>
              <th className="p-3 text-right text-xs font-medium text-gray-500">最高可接受价</th>
              <th className="p-3 text-center text-xs font-medium text-gray-500">京东快递</th>
              <th className="p-3 text-center text-xs font-medium text-gray-500">联系状态</th>
              <th className="p-3 text-center text-xs font-medium text-gray-500">操作</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="p-8 text-center text-gray-400 text-sm">加载中...</td></tr>
            ) : suppliers.map(s => (
              <tr key={s.id} className="table-row">
                <td className="p-3">
                  <div className="flex items-center gap-2">
                    {s.supplierImage && (
                      <img src={s.supplierImage} alt="" className="w-8 h-8 rounded object-cover bg-gray-100" />
                    )}
                    <div>
                      <a
                        href={s.shopUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-blue-600 hover:underline truncate max-w-xs block"
                      >
                        {s.shopName || '未知店铺'}
                      </a>
                      <p className="text-xs text-gray-400">MOQ: {s.moq}</p>
                    </div>
                  </div>
                </td>
                <td className="p-3 text-right">
                  <span className={`font-medium ${s.isQualified ? 'text-green-700' : 'text-red-500'}`}>
                    ¥{s.price.toFixed(2)}
                  </span>
                  {!s.isQualified && (
                    <p className="text-xs text-red-400">超出成本</p>
                  )}
                </td>
                <td className="p-3 text-right text-gray-600">
                  ≤ ¥{s.maxCost.toFixed(2)}
                </td>
                <td className="p-3 text-center">
                  <div className="flex items-center justify-center gap-1">
                    {([1, 2] as const).map(v => (
                      <button
                        key={v}
                        onClick={() => handleJdExpress(s.id, s.canJdExpress === v ? 0 : v)}
                        className={`px-2 py-0.5 rounded text-xs font-medium transition-all ${
                          s.canJdExpress === v
                            ? v === 1 ? 'bg-green-600 text-white' : 'bg-red-500 text-white'
                            : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                        }`}
                      >
                        {v === 1 ? '可以' : '不行'}
                      </button>
                    ))}
                    {s.canJdExpress === 0 && <span className="text-xs text-gray-400">未知</span>}
                  </div>
                </td>
                <td className="p-3 text-center">
                  <ContactBadge status={s.contactStatus} />
                </td>
                <td className="p-3 text-center">
                  <div className="flex items-center justify-center gap-2">
                    <a
                      href={s.itemUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-blue-600 hover:underline"
                    >
                      查看商品
                    </a>
                    {s.contactStatus === 'pending' && (
                      <button
                        className="btn-primary text-xs py-1 px-2"
                        disabled={sending === s.id}
                        onClick={() => handleSendMessage(s.id)}
                      >
                        {sending === s.id ? '发送中...' : '发消息'}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {!loading && suppliers.length === 0 && (
              <tr>
                <td colSpan={6} className="p-12 text-center text-gray-400 text-sm">
                  暂无供应商数据，先在找品页面执行图搜
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function ContactBadge({ status }: { status: Supplier['contactStatus'] }) {
  const map: Record<string, string> = {
    pending:   'badge-pending',
    contacted: 'bg-blue-100 text-blue-700 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium',
    replied:   'bg-purple-100 text-purple-700 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium',
    qualified: 'badge-qualified',
    rejected:  'bg-gray-100 text-gray-500 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium',
  }
  return <span className={map[status] ?? 'badge-pending'}>{CONTACT_STATUS_LABELS[status] ?? status}</span>
}
