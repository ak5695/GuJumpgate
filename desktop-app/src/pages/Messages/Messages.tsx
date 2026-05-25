import { useState, useEffect } from 'react'

declare const window: Window & {
  api: {
    msgTemplate: {
      list: () => Promise<{ data: Array<{ id: string; name: string; content: string; isDefault: boolean }> }>
      save: (t: unknown) => Promise<{ success: boolean }>
    }
  }
}

export default function Messages() {
  const [templates, setTemplates] = useState<Array<{ id: string; name: string; content: string; isDefault: boolean }>>([])
  const [editContent, setEditContent] = useState('')
  const [editName, setEditName] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)

  useEffect(() => {
    window.api.msgTemplate.list().then(res => {
      const data = res.data ?? []
      setTemplates(data)
      if (data.length > 0) {
        setEditContent(data[0].content)
        setEditName(data[0].name)
        setEditingId(data[0].id)
      }
    })
  }, [])

  async function handleSave() {
    const res = await window.api.msgTemplate.save({
      id: editingId,
      name: editName,
      content: editContent,
    })
    if (!res.success) alert('保存失败')
    else {
      const r = await window.api.msgTemplate.list()
      setTemplates(r.data ?? [])
    }
  }

  const VARIABLES = [
    { key: '{{shopName}}',    desc: '供应商店铺名' },
    { key: '{{productName}}', desc: '商品名称' },
  ]

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-4">
        {/* 模板列表 */}
        <div className="card p-4 col-span-1">
          <h2 className="text-sm font-semibold text-gray-700 mb-3">消息模板</h2>
          <div className="space-y-2">
            {templates.map(t => (
              <button
                key={t.id}
                onClick={() => { setEditingId(t.id); setEditContent(t.content); setEditName(t.name) }}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-sm transition-all ${
                  editingId === t.id
                    ? 'bg-blue-50 border border-blue-200 text-blue-700'
                    : 'hover:bg-gray-50 text-gray-700'
                }`}
              >
                <p className="font-medium">{t.name}</p>
                {t.isDefault && <span className="text-xs text-gray-400">默认模板</span>}
              </button>
            ))}
            <button
              onClick={() => { setEditingId(null); setEditContent(''); setEditName('新建模板') }}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm text-blue-600 hover:bg-blue-50"
            >
              + 新建模板
            </button>
          </div>
        </div>

        {/* 编辑区 */}
        <div className="card p-4 col-span-2 space-y-4">
          <h2 className="text-sm font-semibold text-gray-700">编辑模板</h2>
          <div>
            <label className="block text-xs text-gray-500 mb-1">模板名称</label>
            <input className="input" value={editName} onChange={e => setEditName(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">消息内容</label>
            <textarea
              className="input h-40 resize-none"
              value={editContent}
              onChange={e => setEditContent(e.target.value)}
              placeholder="输入消息内容，支持变量如 {{shopName}}、{{productName}}"
            />
          </div>
          <div>
            <p className="text-xs text-gray-500 mb-2">可用变量（点击插入）：</p>
            <div className="flex gap-2">
              {VARIABLES.map(v => (
                <button
                  key={v.key}
                  onClick={() => setEditContent(c => c + v.key)}
                  className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 rounded text-xs text-gray-700"
                >
                  {v.key} <span className="text-gray-400">({v.desc})</span>
                </button>
              ))}
            </div>
          </div>
          <div className="flex justify-between items-center">
            <div className="text-xs text-gray-400 bg-gray-50 rounded p-3 flex-1 mr-4">
              <p className="font-medium text-gray-600 mb-1">预览：</p>
              <p>{editContent.replace('{{shopName}}', '某供应商').replace('{{productName}}', '华为手机壳')}</p>
            </div>
            <button className="btn-primary" onClick={handleSave}>保存模板</button>
          </div>
        </div>
      </div>
    </div>
  )
}
