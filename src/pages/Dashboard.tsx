import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  CheckCircle2,
  Circle,
  Clock3,
  PackageX,
  Shirt,
  ShoppingBag,
  type LucideIcon,
} from 'lucide-react'
import { ErrorNote, OrderCode, Page, StatusPill, statusTones } from '../components/ui'
import { formatDate, money, orderStatuses, relatedProduct, shortId, statusLabel, translateError, type Order, type OrderStatus, type StockRow } from '../lib/format'
import { supabase } from '../lib/supabase'

type Snapshot = {
  products: number
  orders: number
  lowStock: number
  outOfStock: number
  stockRows: number
  revenue: number
  byStatus: Record<OrderStatus, number>
  recent: Order[]
  stock: StockRow[]
}

export default function Dashboard() {
  const [data, setData] = useState<Snapshot | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    let ignore = false

    async function load() {
      const [products, orders, lowStock, outOfStock, stockRows, totals, recent, stock] = await Promise.all([
        client.from('products').select('id', { count: 'exact', head: true }),
        client.from('orders').select('id', { count: 'exact', head: true }),
        client.from('product_stock').select('id', { count: 'exact', head: true }).gt('quantity', 0).lte('quantity', 5),
        client.from('product_stock').select('id', { count: 'exact', head: true }).eq('quantity', 0),
        client.from('product_stock').select('id', { count: 'exact', head: true }),
        client.from('orders').select('total, status'),
        client.from('orders').select('id, customer_name, total, status, created_at, email, phone, address, city, postal_code, notes, stock_committed, user_id, updated_at').order('created_at', { ascending: false }).limit(6),
        client.from('product_stock').select('id, product_id, size, color_name, color_hex, image, quantity, created_at, updated_at, products(name)').lte('quantity', 5).order('quantity').limit(6),
      ])
      const failed = [products, orders, lowStock, outOfStock, stockRows, totals, recent, stock].find((result) => result.error)
      if (failed?.error) throw new Error(translateError(failed.error))
      if (ignore) return

      const byStatus = Object.fromEntries(orderStatuses.map((status) => [status, 0])) as Record<OrderStatus, number>
      let revenue = 0
      for (const row of totals.data ?? []) {
        byStatus[row.status as OrderStatus] = (byStatus[row.status as OrderStatus] ?? 0) + 1
        if (row.status !== 'cancelled') revenue += Number(row.total)
      }

      setData({
        products: products.count ?? 0,
        orders: orders.count ?? 0,
        lowStock: lowStock.count ?? 0,
        outOfStock: outOfStock.count ?? 0,
        stockRows: stockRows.count ?? 0,
        revenue,
        byStatus,
        recent: (recent.data ?? []) as Order[],
        stock: (stock.data ?? []) as StockRow[],
      })
    }

    void load().catch((reason: Error) => {
      if (!ignore) setError(reason.message)
    })
    return () => {
      ignore = true
    }
  }, [])

  const today = new Intl.DateTimeFormat('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())

  return (
    <Page
      title="لوحة القيادة"
      description={`${today} · ملخص المبيعات والمخزون.`}
      action={
        <div className="flex gap-2">
          <Link to="/inventory" className="btn btn-ghost">المخزون</Link>
          <Link to="/orders" className="btn btn-ghost">كل الطلبات</Link>
        </div>
      }
    >
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      {!data && !error ? <DashboardSkeleton /> : null}
      {data ? (
        <>
          {data.stockRows > 0 && data.outOfStock === data.stockRows ? <SetupBanner products={data.products} /> : null}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi icon={Banknote} tone="indigo" label="المبيعات" value={money(data.revenue)} hint="بدون الطلبات الملغاة" href="/orders" />
            <Kpi icon={ShoppingBag} tone="sky" label="الطلبات" value={String(data.orders)} hint={`${data.byStatus.pending} بانتظار المراجعة`} href="/orders" />
            <Kpi icon={Shirt} tone="violet" label="المنتجات" value={String(data.products)} hint={`${data.stockRows} مقاس ولون`} href="/products" />
            <Kpi
              icon={data.outOfStock > 0 ? PackageX : AlertTriangle}
              tone="amber"
              label="تنبيهات المخزون"
              value={String(data.outOfStock + data.lowStock)}
              hint={`${data.outOfStock} نفد · ${data.lowStock} منخفض`}
              href="/inventory?low=1"
            />
          </div>

          <StatusRow byStatus={data.byStatus} />


          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <article className="panel overflow-hidden">
              <header className="panel-header">
                <h2 className="panel-title">أحدث الطلبات</h2>
                <Link to="/orders" className="inline-flex items-center gap-1 text-[13px] font-medium text-accent">
                  عرض الكل <ArrowLeft size={14} />
                </Link>
              </header>
              {data.recent.length === 0 ? (
                <p className="px-5 py-10 text-center text-[13px] text-muted">لا توجد طلبات بعد. ستظهر هنا فور طلب أي عميل من المتجر.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="grid-table min-w-[560px]">
                    <thead>
                      <tr>
                        <th>الطلب</th>
                        <th>العميل</th>
                        <th>الحالة</th>
                        <th>التاريخ</th>
                        <th className="!text-end">الإجمالي</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.recent.map((order) => (
                        <tr key={order.id}>
                          <td><Link to={`/orders/${order.id}`} className="inline-flex"><OrderCode code={shortId(order.id)} /></Link></td>
                          <td>
                            <p className="font-medium">{order.customer_name}</p>
                            <p className="text-xs text-muted" dir="ltr">{order.phone || order.email || '—'}</p>
                          </td>
                          <td><StatusPill status={order.status} /></td>
                          <td className="text-[13px] text-muted">{formatDate(order.created_at)}</td>
                          <td className="text-end font-semibold tabular">{money(order.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </article>

            <article className="panel overflow-hidden">
              <header className="panel-header">
                <h2 className="panel-title">يحتاج إلى إعادة تعبئة</h2>
                <Link to="/inventory?low=1" className="inline-flex items-center gap-1 text-[13px] font-medium text-accent">
                  المخزون <ArrowLeft size={14} />
                </Link>
              </header>
              {data.stock.length === 0 ? (
                <p className="px-5 py-10 text-center text-[13px] text-muted">كل الكميات أعلى من 5.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {data.stock.map((row) => (
                    <li key={row.id} className="flex items-center gap-3 px-5 py-3">
                      <span className="h-3 w-3 shrink-0 rounded-full ring-1 ring-black/10" style={{ background: row.color_hex || '#e5e7eb' }} aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <Link to={`/products/${row.product_id}`} className="block truncate text-[13.5px] font-medium">
                          {relatedProduct(row.products)?.name ?? 'منتج'}
                        </Link>
                        <p className="text-xs text-muted">{row.size} · {row.color_name}</p>
                      </div>
                      <span
                        className={`rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ring-inset tabular ${
                          row.quantity === 0 ? 'bg-danger-soft text-clay ring-red-600/15' : 'bg-warn-soft text-gold ring-amber-600/20'
                        }`}
                      >
                        {row.quantity === 0 ? 'نفد' : `${row.quantity} متبقٍ`}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </article>
          </div>
        </>
      ) : null}
    </Page>
  )
}

const kpiTones = {
  indigo: 'bg-indigo-50 text-indigo-600',
  sky: 'bg-sky-50 text-sky-600',
  violet: 'bg-violet-50 text-violet-600',
  amber: 'bg-amber-50 text-amber-600',
}

function Kpi({
  icon: Icon,
  tone,
  label,
  value,
  hint,
  href,
}: {
  icon: LucideIcon
  tone: keyof typeof kpiTones
  label: string
  value: string
  hint: string
  href: string
}) {
  return (
    <Link to={href} className="panel group block min-w-0 p-4 transition hover:border-line-strong hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[13px] font-medium text-muted">{label}</p>
        <span className={`grid h-9 w-9 place-items-center rounded-lg ${kpiTones[tone]}`}>
          <Icon size={18} />
        </span>
      </div>
      <p className="mt-2 text-[1.65rem] font-bold leading-none tracking-tight tabular">{value}</p>
      <p className="mt-2.5 text-xs text-muted">{hint}</p>
    </Link>
  )
}

function SetupBanner({ products }: { products: number }) {
  const steps = [
    { done: products > 0, label: 'أضف المنتجات والصور' },
    { done: false, label: 'حدّد الكميات لكل مقاس ولون' },
    { done: false, label: 'استقبل أول طلب من المتجر' },
  ]
  return (
    <div className="panel flex flex-col gap-4 border-indigo-100 bg-gradient-to-l from-indigo-50/70 to-white p-5 md:flex-row md:items-center">
      <div className="flex-1">
        <p className="text-[15px] font-semibold">المتجر جاهز تقريبًا</p>
        <p className="mt-1 text-[13px] text-muted">كل الكميات صفر الآن، لذلك تظهر المنتجات في المتجر كـ«نفدت». حدّد الكميات لتبدأ البيع.</p>
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[13px]">
          {steps.map((step) => (
            <li key={step.label} className={`flex items-center gap-1.5 ${step.done ? 'text-muted line-through' : 'text-ink-2'}`}>
              {step.done ? <CheckCircle2 size={15} className="text-ok" /> : <Circle size={15} className="text-subtle" />}
              {step.label}
            </li>
          ))}
        </ul>
      </div>
      <Link to="/inventory" className="btn btn-primary shrink-0">تحديد الكميات</Link>
    </div>
  )
}

function DashboardSkeleton() {
  return (
    <div role="status" aria-label="جارٍ التحميل" className="flex flex-col gap-4">
      <span className="sr-only">جارٍ التحميل…</span>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="panel p-4">
            <span className="skeleton h-3 w-24" />
            <span className="skeleton mt-4 h-7 w-28" />
            <span className="skeleton mt-3 h-2.5 w-20" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="panel p-5">
          <span className="skeleton h-4 w-32" />
          <span className="skeleton mt-6 h-44 w-full" />
        </div>
        <div className="panel space-y-4 p-5">
          <span className="skeleton h-4 w-28" />
          <span className="skeleton h-3 w-full" />
          <span className="skeleton h-3 w-full" />
          <span className="skeleton h-3 w-4/5" />
          <span className="skeleton h-3 w-3/5" />
        </div>
      </div>
    </div>
  )
}

function StatusRow({ byStatus }: { byStatus: Record<OrderStatus, number> }) {
  return (
    <nav aria-label="حالات الطلبات" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {orderStatuses.map((status) => {
        const count = byStatus[status] ?? 0
        const waiting = status === 'pending' && count > 0
        return (
          <Link
            key={status}
            to={`/orders?status=${status}`}
            className={`panel group flex items-center gap-3 px-4 py-3 transition hover:border-accent/40 hover:shadow-sm ${waiting ? 'ring-1 ring-amber-300' : ''}`}
          >
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${statusTones[status].dot}`} aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] text-muted group-hover:text-ink">{statusLabel(status)}</span>
              <span className="mt-0.5 flex items-center gap-1.5 text-xl font-semibold tabular">
                {count}
                {waiting ? <Clock3 size={14} className="text-gold" aria-hidden="true" /> : null}
              </span>
            </span>
            <ArrowLeft size={15} className="text-subtle opacity-0 transition group-hover:opacity-100" aria-hidden="true" />
          </Link>
        )
      })}
    </nav>
  )
}
