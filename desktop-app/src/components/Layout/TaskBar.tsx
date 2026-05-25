import { useEffect, useState } from 'react'
import type { Task } from '@shared/types'

declare const window: Window & { api: Record<string, unknown> & { on: (c: string, fn: (...a: unknown[]) => void) => void; off: (c: string, fn: (...a: unknown[]) => void) => void; task: { list: () => Promise<{ data: Task[] }> } } }

export default function TaskBar() {
  const [tasks, setTasks] = useState<Task[]>([])

  useEffect(() => {
    window.api.task.list().then(res => setTasks(res.data ?? []))

    const handler = (task: unknown) => {
      setTasks(prev => {
        const t = task as Task
        const idx = prev.findIndex(x => x.id === t.id)
        if (idx >= 0) {
          const next = [...prev]
          next[idx] = t
          return next
        }
        return [t, ...prev].slice(0, 20)
      })
    }

    window.api.on('task:updated', handler as (...a: unknown[]) => void)
    window.api.on('task:created', handler as (...a: unknown[]) => void)
    return () => {
      window.api.off('task:updated', handler as (...a: unknown[]) => void)
      window.api.off('task:created', handler as (...a: unknown[]) => void)
    }
  }, [])

  const running = tasks.filter(t => t.status === 'running')
  const pending = tasks.filter(t => t.status === 'pending')

  if (running.length === 0 && pending.length === 0) {
    return (
      <div className="p-3 border-t border-gray-100">
        <p className="text-xs text-gray-400 text-center">队列空闲</p>
      </div>
    )
  }

  return (
    <div className="p-3 border-t border-gray-100 space-y-2">
      <p className="text-xs font-medium text-gray-500">
        运行中 {running.length} · 待执行 {pending.length}
      </p>
      {running.slice(0, 2).map(t => (
        <div key={t.id} className="space-y-1">
          <p className="text-xs text-gray-600 truncate">{taskTypeLabel(t.type)}</p>
          <div className="w-full bg-gray-100 rounded-full h-1.5">
            <div
              className="bg-blue-500 h-1.5 rounded-full transition-all duration-300"
              style={{ width: `${t.progress}%` }}
            />
          </div>
          <p className="text-xs text-gray-400">{t.current}/{t.total || '?'}</p>
        </div>
      ))}
    </div>
  )
}

function taskTypeLabel(type: Task['type']): string {
  const labels: Record<Task['type'], string> = {
    scrape_category: '抓取商品',
    image_search:    '图搜中',
    send_message:    '发消息',
    list_product:    '铺货中',
    sync_stores:     '同步店铺',
  }
  return labels[type] ?? type
}
