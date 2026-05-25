import { Routes, Route, Navigate } from 'react-router-dom'
import Layout from './components/Layout/Layout'
import Dashboard from './pages/Dashboard/Dashboard'
import ProductFinder from './pages/ProductFinder/ProductFinder'
import SupplierList from './pages/SupplierList/SupplierList'
import PricingTemplates from './pages/PricingTemplates/PricingTemplates'
import StoreManagement from './pages/StoreManagement/StoreManagement'
import Messages from './pages/Messages/Messages'
import Settings from './pages/Settings/Settings'

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/"           element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard"  element={<Dashboard />} />
        <Route path="/products"   element={<ProductFinder />} />
        <Route path="/suppliers"  element={<SupplierList />} />
        <Route path="/pricing"    element={<PricingTemplates />} />
        <Route path="/stores"     element={<StoreManagement />} />
        <Route path="/messages"   element={<Messages />} />
        <Route path="/settings"   element={<Settings />} />
      </Routes>
    </Layout>
  )
}
