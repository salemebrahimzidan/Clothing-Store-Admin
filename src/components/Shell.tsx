import { useEffect, useState, type FormEvent } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { BarChart3, Bell,
  ChevronLeft,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Search,
  Shield,
  Shirt,
  ShoppingBag,
  Store,
  Truck,
  Users,
  Warehouse,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { orderStatuses, statusLabel, type OrderStatus } from '../lib/format'
import { supabase } from '../lib/supabase'
import { statusTones } from './ui'

type NavItem = { to: string; label: string; icon: LucideIcon; end?: boolean }

const sections: { title: string; items: NavItem[] }[] = [
  { title: 'عام', items: [
    { to: '/', label: 'لوحة القيادة', icon: LayoutDashboard, end: true },
    { to: '/reports', label: 'الطلبات اليومية', icon: BarChart3 },
  ] },
  {
    title: 'الكتالوج',
    items: [
      { to: '/products', label: 'المنتجات', icon: Shirt },
      { to: '/inventory', label: 'المخزون', icon: Warehouse },
    ],
  },
  {
    title: 'المبيعات',
    items: [
      { to: '/orders', label: 'الطلبات', icon: ShoppingBag },
      { to: '/customers', label: 'العملاء', icon: Users },
    ],
  },
  { title: 'الإعدادات', items: [
    { to: '/shipping', label: 'مصاريف الشحن', icon: Truck },
    { to: '/access', label: 'الصلاحيات', icon: Shield },
  ] },
]

function headingFor(pathname: string) {
  if (pathname === '/') return 'لوحة القيادة'
  if (pathname === '/products') return 'المنتجات'
  if (pathname === '/products/new') return 'منتج جديد'
  if (pathname.startsWith('/products/')) return 'تعديل المنتج'
  if (pathname === '/orders') return 'الطلبات'
  if (pathname.startsWith('/orders/')) return 'تفاصيل الطلب'
  if (pathname === '/customers') return 'العملاء'
  if (pathname === '/inventory') return 'المخزون'
  if (pathname === '/access') return 'الصلاحيات'
  if (pathname === '/shipping') return 'مصاريف الشحن'
  return 'لوحة المتجر'
}

function useOrderCounts(refreshKey: string) {
  const [counts, setCounts] = useState<Partial<Record<OrderStatus, number>>>({})
  useEffect(() => {
    if (!supabase) return
    const client = supabase
    let ignore = false
    void Promise.all(
      orderStatuses.map(async (status) => {
        const { count } = await client.from('orders').select('id', { count: 'exact', head: true }).eq('status', status)
        return [status, count ?? 0] as const
      }),
    ).then((entries) => {
      if (!ignore) setCounts(Object.fromEntries(entries))
    })
    return () => {
      ignore = true
    }
  }, [refreshKey])
  return counts
}

function initials(email: string | null) {
  return (email ?? '?').slice(0, 1).toUpperCase()
}

export default function Shell() {
  const { email, signOut } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const heading = headingFor(location.pathname)
  const counts = useOrderCounts(location.pathname + location.search)
  const pending = counts.pending ?? 0
  const activeStatus = location.pathname === '/orders' ? new URLSearchParams(location.search).get('status') : null
  const storeUrl = import.meta.env.VITE_STORE_URL

  useEffect(() => {
    setOpen(false)
    window.scrollTo(0, 0)
  }, [location.pathname])

  useEffect(() => {
    if (!open) return
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  function onSearch(event: FormEvent) {
    event.preventDefault()
    const term = search.trim()
    navigate(term ? `/orders?q=${encodeURIComponent(term)}` : '/orders')
  }

  function navClass(isActive: boolean) {
    return `group flex items-center gap-3 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition ${
      isActive ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-slate-50 hover:text-ink'
    }`
  }

  return (
    <div className="min-h-screen">
      {open ? (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-slate-900/30 backdrop-blur-[2px] lg:hidden"
          aria-label="إغلاق القائمة"
          onClick={() => setOpen(false)}
        />
      ) : null}

      <aside
        className={`fixed inset-y-0 start-0 z-40 flex w-[264px] flex-col border-e border-line bg-card transition-transform ${
          open ? 'translate-x-0' : 'max-lg:translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between gap-3 border-b border-line px-4">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm shadow-indigo-500/30">
              <Shirt size={18} />
            </span>
            <span className="leading-tight">
              <span className="block text-[14px] font-bold text-ink">Clothing Store</span>
              <span className="block text-[11.5px] text-muted">لوحة الإدارة</span>
            </span>
          </Link>
          <button type="button" className="btn btn-ghost btn-icon lg:hidden" onClick={() => setOpen(false)} aria-label="إغلاق">
            <X size={16} />
          </button>
        </div>

        <nav className="scroll-thin flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4" aria-label="القائمة الرئيسية">
          {sections.map((section) => (
            <div key={section.title}>
              <p className="mb-1.5 px-2.5 text-[11px] font-semibold tracking-wide text-subtle">{section.title}</p>
              <div className="flex flex-col gap-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon
                  const isOrders = item.to === '/orders'
                  return (
                    <div key={item.to}>
                      <NavLink to={item.to} end={item.end} className={({ isActive }) => navClass(isActive && !(isOrders && activeStatus))}>
                        <Icon size={17} className="shrink-0 opacity-80" />
                        <span className="flex-1">{item.label}</span>
                        {isOrders && pending > 0 ? (
                          <span className="rounded-full bg-accent px-1.5 py-px text-[11px] font-semibold text-white tabular">{pending}</span>
                        ) : null}
                      </NavLink>
                      {isOrders ? (
                        <div className="mt-0.5 flex flex-col gap-px border-s border-line ms-[1.15rem] ps-2">
                          {orderStatuses.map((status) => {
                            const active = activeStatus === status
                            return (
                              <Link
                                key={status}
                                to={`/orders?status=${status}`}
                                aria-current={active ? 'page' : undefined}
                                className={`flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] transition ${
                                  active ? 'bg-accent-soft font-medium text-accent' : 'text-muted hover:bg-slate-50 hover:text-ink'
                                }`}
                              >
                                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusTones[status].dot}`} aria-hidden="true" />
                                <span className="flex-1">{statusLabel(status)}</span>
                                <span className="text-[11.5px] text-subtle tabular">{counts[status] ?? '–'}</span>
                              </Link>
                            )
                          })}
                        </div>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </nav>

        {storeUrl ? (
          <div className="px-3 pb-2">
            <a href={storeUrl} target="_blank" rel="noreferrer" className={navClass(false)}>
              <Store size={17} className="opacity-80" />
              <span className="flex-1">عرض المتجر</span>
              <ChevronLeft size={15} className="opacity-50" />
            </a>
          </div>
        ) : null}

        <div className="border-t border-line p-3">
          <div className="flex items-center gap-3 rounded-xl p-2">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-900 text-[13px] font-semibold text-white">
              {initials(email)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold" dir="ltr">{email}</p>
              <p className="text-[11.5px] text-muted">مدير المتجر</p>
            </div>
            <button
              type="button"
              className="grid h-8 w-8 place-items-center rounded-lg text-muted transition hover:bg-slate-100 hover:text-clay"
              onClick={() => void signOut()}
              aria-label="تسجيل الخروج"
              title="تسجيل الخروج"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      <div className="lg:ps-[264px]">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-white/85 px-4 backdrop-blur md:px-8">
          <button type="button" className="btn btn-ghost btn-icon lg:hidden" onClick={() => setOpen(true)} aria-label="فتح القائمة">
            <Menu size={17} />
          </button>
          <p className="truncate text-[15px] font-semibold lg:hidden">{heading}</p>
          <form onSubmit={onSearch} className="relative hidden w-full max-w-sm md:block" role="search">
            <Search size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-subtle" />
            <input
              className="field !min-h-9 bg-paper ps-9 text-[13px] focus:bg-white"
              placeholder="ابحث في الطلبات بالاسم أو الهاتف…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="بحث في الطلبات"
            />
          </form>
          <div className="ms-auto flex items-center gap-2">
            <Link
              to="/orders?status=pending"
              className="relative grid h-9 w-9 place-items-center rounded-lg text-muted transition hover:bg-slate-100 hover:text-ink"
              aria-label={pending > 0 ? `${pending} طلبات بانتظار المراجعة` : 'لا توجد طلبات جديدة'}
              title="طلبات بانتظار المراجعة"
            >
              <Bell size={17} />
              {pending > 0 ? <span className="absolute end-1.5 top-1.5 h-2 w-2 rounded-full bg-clay ring-2 ring-white" /> : null}
            </Link>
            <Link to="/products/new" className="btn btn-primary !min-h-9">
              <Plus size={16} />
              <span className="hidden sm:inline">منتج جديد</span>
            </Link>
          </div>
        </header>
        <main className="px-4 py-6 md:px-8 md:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
