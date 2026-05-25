import { useState, useEffect } from 'react'

declare const window: Window & {
  api: {
    auth: {
      list:             () => Promise<{ data: Array<{ platform: string; isLoggedIn: boolean; lastLoginAt?: number }> }>
      openLogin:        (p: string) => Promise<{ success: boolean }>
      checkLogin:       (p: string) => Promise<{ success: boolean; data: boolean }>
      logout:           (p: string) => Promise<{ success: boolean }>
      saveMiaoshou:     (c: unknown) => Promise<{ success: boolean; error?: string }>
      getMiaoshouConfig:() => Promise<{ data: { appKey: string; appSecret: string; baseUrl: string } | null }>
    }
  }
}

const PLATFORMS = [
  {
    key: 'jd',
    label: '京东账号',
    icon: '🛒',
    desc: '用于抓取竞品数据（价格/销量/图片），1个账号即可',
    loginUrl: 'https://passport.jd.com/new/login.aspx',
  },
  {
    key: '1688',
    label: '1688账号',
    icon: '🏭',
    desc: '用于图搜找货、联系供应商询问京东快递',
    loginUrl: 'https://login.1688.com/member/signin.htm',
  },
]

export default function Settings() {
  const [accounts, setAccounts]     = useState<Record<string, { isLoggedIn: boolean; lastLoginAt?: number }>>({})
  const [checking, setChecking]     = useState<string | null>(null)
  const [miaoshouConfig, setMiaoshouConfig] = useState({ appKey: '', appSecret: '', baseUrl: 'https://open.miaoshoucrm.com' })
  const [savingMiaoshou, setSavingMiaoshou] = useState(false)

  useEffect(() => {
    loadAccounts()
    window.api.auth.getMiaoshouConfig().then(res => {
      if (res.data) setMiaoshouConfig(res.data)
    })
  }, [])

  async function loadAccounts() {
    const res = await window.api.auth.list()
    const map: Record<string, { isLoggedIn: boolean; lastLoginAt?: number }> = {}
    for (const a of (res.data ?? [])) {
      map[a.platform] = { isLoggedIn: a.isLoggedIn, lastLoginAt: a.lastLoginAt }
    }
    setAccounts(map)
  }

  async function handleOpenLogin(platform: string) {
    await window.api.auth.openLogin(platform as 'jd' | '1688')
  }

  async function handleCheckLogin(platform: string) {
    setChecking(platform)
    const res = await window.api.auth.checkLogin(platform as 'jd' | '1688')
    await loadAccounts()
    if (!res.data) alert(`${platform} 未检测到登录状态，请在打开的浏览器中完成登录`)
    else alert(`${platform} 登录状态正常！`)
    setChecking(null)
  }

  async function handleLogout(platform: string) {
    await window.api.auth.logout(platform as 'jd' | '1688')
    await loadAccounts()
  }

  async function handleSaveMiaoshou() {
    setSavingMiaoshou(true)
    const res = await window.api.auth.saveMiaoshou(miaoshouConfig)
    if (!res.success) alert('配置失败: ' + res.error)
    else alert('妙手配置验证成功！')
    setSavingMiaoshou(false)
  }

  return (
    <div className="space-y-6 max-w-2xl">
      {/* 账号登录 */}
      <div className="card p-6">
        <h2 className="text-sm font-semibold text-gray-700 mb-5">账号管理</h2>
        <div className="space-y-4">
          {PLATFORMS.map(p => {
            const account = accounts[p.key]
            const isLoggedIn = account?.isLoggedIn ?? false
            return (
              <div key={p.key} className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
                <div className="flex items-center gap-3">
                  <span className="text-2xl">{p.icon}</span>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-medium text-gray-800">{p.label}</p>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                        isLoggedIn ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
                      }`}>
                        {isLoggedIn ? '已登录' : '未登录'}
                      </span>
                    </div>
                    <p className="text-xs text-gray-400 mt-0.5">{p.desc}</p>
                    {account?.lastLoginAt && (
                      <p className="text-xs text-gray-400">
                        最后登录: {new Date(account.lastLoginAt).toLocaleString('zh-CN')}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex gap-2">
                  {!isLoggedIn ? (
                    <button
                      className="btn-primary text-sm"
                      onClick={() => handleOpenLogin(p.key)}
                    >
                      去登录
                    </button>
                  ) : (
                    <button
                      className="btn-secondary text-sm"
                      onClick={() => handleLogout(p.key)}
                    >
                      退出
                    </button>
                  )}
                  <button
                    className="btn-secondary text-sm"
                    onClick={() => handleCheckLogin(p.key)}
                    disabled={checking === p.key}
                  >
                    {checking === p.key ? '检测中...' : '检测状态'}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* 妙手配置 */}
      <div className="card p-6">
        <h2 className="text-sm font-semibold text-gray-700 mb-2">妙手 ERP 配置</h2>
        <p className="text-xs text-gray-400 mb-5">
          在妙手开放平台申请 AppKey，用于同步店铺和自动铺货
        </p>
        <div className="space-y-3">
          <div>
            <label className="block text-xs text-gray-500 mb-1">AppKey</label>
            <input
              className="input"
              value={miaoshouConfig.appKey}
              onChange={e => setMiaoshouConfig(c => ({ ...c, appKey: e.target.value }))}
              placeholder="妙手开放平台 AppKey"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">AppSecret</label>
            <input
              type="password"
              className="input"
              value={miaoshouConfig.appSecret}
              onChange={e => setMiaoshouConfig(c => ({ ...c, appSecret: e.target.value }))}
              placeholder="妙手开放平台 AppSecret"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">API 地址</label>
            <input
              className="input"
              value={miaoshouConfig.baseUrl}
              onChange={e => setMiaoshouConfig(c => ({ ...c, baseUrl: e.target.value }))}
            />
          </div>
          <button
            className="btn-primary"
            onClick={handleSaveMiaoshou}
            disabled={savingMiaoshou || !miaoshouConfig.appKey || !miaoshouConfig.appSecret}
          >
            {savingMiaoshou ? '验证中...' : '保存并验证'}
          </button>
        </div>
      </div>
    </div>
  )
}
