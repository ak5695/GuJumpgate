import { contextBridge, ipcRenderer } from 'electron'

// 暴露给渲染进程的安全 API
contextBridge.exposeInMainWorld('api', {
  // 认证
  auth: {
    list:             ()              => ipcRenderer.invoke('auth:list'),
    openLogin:        (p: string)     => ipcRenderer.invoke('auth:openLogin', p),
    checkLogin:       (p: string)     => ipcRenderer.invoke('auth:checkLogin', p),
    logout:           (p: string)     => ipcRenderer.invoke('auth:logout', p),
    saveMiaoshou:     (c: unknown)    => ipcRenderer.invoke('auth:saveMiaoshou', c),
    getMiaoshouConfig:()              => ipcRenderer.invoke('auth:getMiaoshouConfig'),
  },

  // 商品
  product: {
    list:         (opts: unknown)              => ipcRenderer.invoke('product:list', opts),
    scrape:       (params: unknown)            => ipcRenderer.invoke('product:scrape', params),
    fetchImages:  (skuId: string)              => ipcRenderer.invoke('product:fetchImages', skuId),
    updateStatus: (id: string, s: string)      => ipcRenderer.invoke('product:updateStatus', id, s),
    count:        (status?: string)            => ipcRenderer.invoke('product:count', status),
  },

  // 供应商
  supplier: {
    list:            (opts: unknown)            => ipcRenderer.invoke('supplier:list', opts),
    imageSearch:     (params: unknown)          => ipcRenderer.invoke('supplier:imageSearch', params),
    batchImageSearch:(ids: string[])            => ipcRenderer.invoke('supplier:batchImageSearch', ids),
    sendMessage:     (id: string, tpl?: string) => ipcRenderer.invoke('supplier:sendMessage', id, tpl),
    updateJdExpress: (id: string, v: number, n?: string) => ipcRenderer.invoke('supplier:updateJdExpress', id, v, n),
    count:           (opts: unknown)            => ipcRenderer.invoke('supplier:count', opts),
  },

  // 店铺 & 铺货
  store: {
    list:    (status?: string)  => ipcRenderer.invoke('store:list', status),
    sync:    ()                 => ipcRenderer.invoke('store:sync'),
    update:  (s: unknown)       => ipcRenderer.invoke('store:update', s),
  },
  assignment: {
    preview: (p: unknown) => ipcRenderer.invoke('assignment:preview', p),
    assign:  (p: unknown) => ipcRenderer.invoke('assignment:assign', p),
    list:    (s?: string) => ipcRenderer.invoke('assignment:list', s),
    publish: ()           => ipcRenderer.invoke('assignment:publish'),
  },

  // 加价模板
  pricing: {
    list:     ()             => ipcRenderer.invoke('pricing:list'),
    save:     (t: unknown)   => ipcRenderer.invoke('pricing:save', t),
    delete:   (id: string)   => ipcRenderer.invoke('pricing:delete', id),
    reversal: (p: unknown)   => ipcRenderer.invoke('pricing:reversal', p),
  },
  msgTemplate: {
    list: ()           => ipcRenderer.invoke('msgTemplate:list'),
    save: (t: unknown) => ipcRenderer.invoke('msgTemplate:save', t),
  },

  // 任务队列
  task: {
    list:   ()  => ipcRenderer.invoke('task:list'),
    pause:  ()  => ipcRenderer.invoke('task:pause'),
    resume: ()  => ipcRenderer.invoke('task:resume'),
    clear:  ()  => ipcRenderer.invoke('task:clear'),
  },

  // 仪表板
  dashboard: {
    stats: () => ipcRenderer.invoke('dashboard:stats'),
  },

  // 事件监听
  on: (channel: string, fn: (...args: unknown[]) => void) => {
    ipcRenderer.on(channel, (_e, ...args) => fn(...args))
  },
  off: (channel: string, fn: (...args: unknown[]) => void) => {
    ipcRenderer.removeListener(channel, fn as never)
  },
})
