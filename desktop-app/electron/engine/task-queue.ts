import { EventEmitter } from 'events'
import type { Task, TaskType, TaskStatus } from '@shared/types'
import { nanoid } from 'nanoid'

interface QueueTask {
  meta: Task
  execute: () => Promise<Record<string, unknown>>
}

class TaskQueue extends EventEmitter {
  private queue: QueueTask[] = []
  private running = 0
  private readonly MAX_CONCURRENT = 2
  private paused = false

  // 延迟配置（毫秒）
  private delays = {
    scrape_category: { min: 2000, max: 5000 },
    image_search:    { min: 3000, max: 6000 },
    send_message:    { min: 5000, max: 10000 },
    list_product:    { min: 2000, max: 4000 },
    sync_stores:     { min: 1000, max: 2000 },
  }

  add(
    type: TaskType,
    payload: Record<string, unknown>,
    execute: (task: Task) => Promise<Record<string, unknown>>
  ): Task {
    const task: Task = {
      id:        nanoid(),
      type,
      status:    'pending',
      progress:  0,
      total:     0,
      current:   0,
      payload,
      createdAt: Date.now(),
    }

    this.queue.push({
      meta: task,
      execute: () => execute(task),
    })

    this.emit('task:created', task)
    this.drain()
    return task
  }

  pause(): void  { this.paused = true }
  resume(): void { this.paused = false; this.drain() }

  cancelAll(): void {
    this.queue = []
    this.emit('queue:cleared')
  }

  getAll(): Task[] {
    return this.queue.map(q => q.meta)
  }

  private async drain(): Promise<void> {
    if (this.paused || this.running >= this.MAX_CONCURRENT) return

    const item = this.queue.shift()
    if (!item) return

    this.running++
    item.meta.status = 'running'
    this.emit('task:updated', item.meta)

    try {
      const delay = this.delays[item.meta.type]
      await randomDelay(delay.min, delay.max)

      const result = await item.execute()
      item.meta.status      = 'done'
      item.meta.progress    = 100
      item.meta.result      = result
      item.meta.completedAt = Date.now()
    } catch (err) {
      item.meta.status   = 'error'
      item.meta.errorMsg = err instanceof Error ? err.message : String(err)
      item.meta.completedAt = Date.now()
    } finally {
      this.running--
      this.emit('task:updated', item.meta)
      this.drain()
    }
  }

  updateProgress(taskId: string, current: number, total: number): void {
    const item = this.queue.find(q => q.meta.id === taskId)
    if (item) {
      item.meta.current  = current
      item.meta.total    = total
      item.meta.progress = total > 0 ? Math.round((current / total) * 100) : 0
      this.emit('task:updated', item.meta)
    }
  }
}

export function randomDelay(min: number, max: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, min + Math.random() * (max - min)))
}

export const taskQueue = new TaskQueue()
