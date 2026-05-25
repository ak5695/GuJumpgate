import { useState, useEffect } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import TaskBar from './TaskBar'

const NAV_ITEMS = [
  { path: '/dashboard', icon: '▤',  label: '概览' },
  { path: '/products',  icon: '🔍', label: '找品' },
  { path: '/suppliers', icon: '🏭', label: '供应商' },
  { path: '/pricing',   icon: '💰', label: '加价模板' },
  { path: '/stores',    icon: '🏪', label: '店铺铺货' },
  { path: '/messages',  icon: '💬', label: '沟通记录' },
  { path: '/settings',  icon: '⚙️', label: '设置' },
]

export default function Layout({ children }: { children: React.ReactNode }) {
  const location = useLocation()
  const currentNav = NAV_ITEMS.find(n => location.pathname.startsWith(n.path))

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-gray-50">
      {/* 左侧导航 */}
      <aside className="w-52 bg-white border-r border-gray-100 flex flex-col shadow-sm flex-shrink-0">
        {/* Mac 标题栏占位 */}
        <div className="h-12 titlebar-drag flex items-center px-4 border-b border-gray-100">
          <span className="text-sm font-bold text-gray-800">京麦选品工具</span>
        </div>

        <nav className="flex-1 p-3 space-y-1 titlebar-no-drag overflow-y-auto">
          {NAV_ITEMS.map(item => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                }`
              }
            >
              <span className="text-base w-5 text-center">{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* 任务队列状态 */}
        <TaskBar />
      </aside>

      {/* 主内容区 */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* 顶部标题栏 */}
        <header className="h-12 titlebar-drag bg-white border-b border-gray-100 flex items-center px-6 flex-shrink-0">
          <h1 className="text-base font-semibold text-gray-800 titlebar-no-drag">
            {currentNav?.label ?? ''}
          </h1>
        </header>

        <div className="flex-1 overflow-auto p-6">
          {children}
        </div>
      </main>
    </div>
  )
}
