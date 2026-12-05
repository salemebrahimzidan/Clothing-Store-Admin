import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/AuthProvider'
import Shell from './components/Shell'
import { SplashScreen } from './components/ui'
import Access from './pages/Access'
import Customers from './pages/Customers'
import Dashboard from './pages/Dashboard'
import Inventory from './pages/Inventory'
import Login from './pages/Login'
import OrderDetails from './pages/OrderDetails'
import Orders from './pages/Orders'
import NotFound from './pages/NotFound'
import ProductForm from './pages/ProductForm'
import Products from './pages/Products'
import Reports from './pages/Reports'
import Shipping from './pages/Shipping'

function RequireAdmin() {
  const { ready, email } = useAuth()
  if (!ready) return <SplashScreen />
  if (!email) return <Navigate to="/login" replace />
  return <Shell />
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<RequireAdmin />}>
        <Route index element={<Dashboard />} />
        <Route path="reports" element={<Reports />} />
        <Route path="products" element={<Products />} />
        <Route path="products/new" element={<ProductForm />} />
        <Route path="products/:id" element={<ProductForm />} />
        <Route path="orders" element={<Orders />} />
        <Route path="orders/:id" element={<OrderDetails />} />
        <Route path="customers" element={<Customers />} />
        <Route path="inventory" element={<Inventory />} />
        <Route path="access" element={<Access />} />
        <Route path="shipping" element={<Shipping />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
