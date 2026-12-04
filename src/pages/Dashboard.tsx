import { useEffect, useMemo, useState } from 'react'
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
import { ErrorNote, Page, Spinner, StatusPill, statusTones } from '../components/ui'
import { formatDate, money, orderStatuses, relatedProduct, shortId, statusLabel, translateError, type Order, type OrderStatus, type StockRow } from '../lib/format'
import { supabase } from '../lib/supabase'

const DAYS = 14

type Snapshot = {
  products: number
  orders: number
  lowStock: number
  outOfStock: number
  stockRows: number
  revenue: number
  byStatus: Record<OrderStatus, number>
  daily: { day: Date; orders: number; revenue: number }[]
  recent: Order[]
  stock: StockRow[]
}

function startOfDay(date: Date) {
  const copy = new Date(date)
  copy.setHours(0, 0, 0, 0)
  return copy
}

export default function Dashboard() {
  const [data, setData] = useState<Snapshot | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    let ignore = false
    const since = startOfDay(new Date(Date.now() - (DAYS - 1) * 86_400_000))

    async function load() {
      const [products, orders, lowStock, outOfStock, stockRows, totals, recent, stock, period] = await Promise.all([
        client.from('products').select('id', { count: 'exact', head: true }),
        client.from('orders').select('id', { count: 'exact', head: true }),
        client.from('product_stock').select('id', { count: 'exact', head: true }).gt('quantity', 0).lte('quantity', 5),
        client.from('product_stock').select('id', { count: 'exact', head: true }).eq('quantity', 0),
        client.from('product_stock').select('id', { count: 'exact', head: true }),
        client.from('orders').select('total, status'),
        client.from('orders').select('id, customer_name, total, status, created_at, email, phone, address, city, postal_code, notes, stock_committed, user_id, updated_at').order('created_at', { ascending: false }).limit(6),
        client.from('product_stock').select('id, product_id, size, color_name, color_hex, image, quantity, created_at, updated_at, products(name)').lte('quantity', 5).order('quantity').limit(6),
        client.from('orders').select('created_at, total, status').gte('created_at', since.toISOString()),
      ])
      const failed = [products, orders, lowStock, outOfStock, stockRows, totals, recent, stock, period].find((result) => result.error)
      if (failed?.error) throw new Error(translateError(failed.error))
      if (ignore) return

      const byStatus = Object.fromEntries(orderStatuses.map((status) => [status, 0])) as Record<OrderStatus, number>
      let revenue = 0
      for (const row of totals.data ?? []) {
        byStatus[row.status as OrderStatus] = (byStatus[row.status as OrderStatus] ?? 0) + 1
        if (row.status !== 'cancelled') revenue += Number(row.total)
      }

      const daily = Array.from({ length: DAYS }, (_, index) => ({
        day: new Date(since.getTime() + index * 86_400_000),
        orders: 0,
        revenue: 0,
      }))
      for (const row of period.data ?? []) {
        const index = Math.floor((startOfDay(new Date(row.created_at)).getTime() - since.getTime()) / 86_400_000)
        const bucket = daily[index]
        if (!bucket) continue
        bucket.orders += 1
        if (row.status !== 'cancelled') bucket.revenue += Number(row.total)
      }

      setData({
        products: products.count ?? 0,
        orders: orders.count ?? 0,
        lowStock: lowStock.count ?? 0,
        outOfStock: outOfStock.count ?? 0,
        stockRows: stockRows.count ?? 0,
        revenue,
        byStatus,
        daily,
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
      {!data && !error ? <Spinner /> : null}
      {data ? (
        <>
          {data.stockRows > 0 && data.outOfStock === data.stockRows ? <SetupBanner products={data.products} /> : null}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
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

          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <OrdersChart daily={data.daily} />
            <StatusBreakdown byStatus={data.byStatus} total={data.orders} />
          </div>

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
                          <td><Link to={`/orders/${order.id}`} className="font-medium tabular" dir="ltr">#{shortId(order.id)}</Link></td>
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
    <Link to={href} className="panel group block p-5 transition hover:border-line-strong hover:shadow-md">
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

function OrdersChart({ daily }: { daily: Snapshot['daily'] }) {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(4, ...daily.map((point) => point.orders))
  const ticks = useMemo(() => {
    const step = Math.max(1, Math.ceil(max / 4))
    return Array.from({ length: Math.floor(max / step) + 1 }, (_, index) => index * step)
  }, [max])
  const top = ticks[ticks.length - 1] || 1
  const totalOrders = daily.reduce((sum, point) => sum + point.orders, 0)
  const totalRevenue = daily.reduce((sum, point) => sum + point.revenue, 0)
  const dayLabel = new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'short' })
  const active = hover !== null ? daily[hover] : null

  return (
    <article className="panel overflow-hidden">
      <header className="panel-header">
        <div>
          <h2 className="panel-title">الطلبات اليومية</h2>
          <p className="mt-0.5 text-xs text-muted">آخر {DAYS} يومًا</p>
        </div>
        <div className="text-end">
          <p className="text-lg font-bold leading-none tabular">{totalOrders}</p>
          <p className="mt-1 text-xs text-muted tabular">{money(totalRevenue)}</p>
        </div>
      </header>
      <div className="px-5 pb-4 pt-5">
        <div className="relative h-52" dir="ltr">
          {ticks.map((tick) => (
            <div key={tick} className="absolute inset-x-0 flex translate-y-1/2 items-center gap-2" style={{ bottom: `${(tick / top) * 100}%` }}>
              <span className="w-6 text-end text-[11px] leading-none text-subtle tabular">{tick}</span>
              <span className={`h-px flex-1 ${tick === 0 ? 'bg-line-strong' : 'bg-slate-100'}`} />
            </div>
          ))}
          <div className="absolute inset-y-0 end-0 start-8 flex items-end gap-[2px]" onMouseLeave={() => setHover(null)}>
            {daily.map((point, index) => (
              <button
                key={point.day.toISOString()}
                type="button"
                className="group relative flex h-full flex-1 items-end justify-center outline-none"
                onMouseEnter={() => setHover(index)}
                onFocus={() => setHover(index)}
                onBlur={() => setHover(null)}
                aria-label={`${dayLabel.format(point.day)}: ${point.orders} طلب، ${money(point.revenue)}`}
              >
                <span className={`absolute inset-0 rounded-md transition ${hover === index ? 'bg-slate-100/70' : ''}`} />
                <span
                  className={`relative w-full max-w-7 rounded-t-[4px] transition ${hover === index ? 'bg-accent-hover' : 'bg-accent'}`}
                  style={{ height: point.orders ? `${(point.orders / top) * 100}%` : '2px', opacity: point.orders ? 1 : 0.25 }}
                />
              </button>
            ))}
          </div>
          {active ? (
            <div
              className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 rounded-lg bg-slate-900 px-3 py-2 text-xs text-white shadow-lg"
              style={{ left: `calc(2rem + (100% - 2rem) * ${(hover! + 0.5) / daily.length})` }}
              dir="rtl"
            >
              <p className="font-semibold">{dayLabel.format(active.day)}</p>
              <p className="mt-0.5 text-white/80 tabular">{active.orders} طلب · {money(active.revenue)}</p>
            </div>
          ) : null}
        </div>
        <div className="mt-2 flex justify-between ps-8 text-[11px] text-subtle" dir="ltr">
          <span>{dayLabel.format(daily[0].day)}</span>
          <span>{dayLabel.format(daily[Math.floor(daily.length / 2)].day)}</span>
          <span>{dayLabel.format(daily[daily.length - 1].day)}</span>
        </div>
        <table className="sr-only">
          <caption>الطلبات اليومية لآخر {DAYS} يومًا</caption>
          <thead><tr><th>اليوم</th><th>الطلبات</th><th>المبيعات</th></tr></thead>
          <tbody>
            {daily.map((point) => (
              <tr key={point.day.toISOString()}><td>{dayLabel.format(point.day)}</td><td>{point.orders}</td><td>{money(point.revenue)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  )
}

function StatusBreakdown({ byStatus, total }: { byStatus: Record<OrderStatus, number>; total: number }) {
  return (
    <article className="panel overflow-hidden">
      <header className="panel-header">
        <h2 className="panel-title">حالات الطلبات</h2>
        <span className="text-xs text-muted tabular">{total} إجمالي</span>
      </header>
      <ul className="flex flex-col gap-4 px-5 py-5">
        {orderStatuses.map((status) => {
          const count = byStatus[status] ?? 0
          const share = total ? (count / total) * 100 : 0
          return (
            <li key={status}>
              <Link to={`/orders?status=${status}`} className="group block">
                <div className="flex items-center gap-2 text-[13px]">
                  <span className={`h-2 w-2 rounded-full ${statusTones[status].dot}`} aria-hidden="true" />
                  <span className="flex-1 text-ink-2 group-hover:text-ink">{statusLabel(status)}</span>
                  {status === 'pending' && count > 0 ? <Clock3 size={13} className="text-gold" aria-hidden="true" /> : null}
                  <span className="font-semibold tabular">{count}</span>
                  <span className="w-10 text-end text-xs text-subtle tabular">{Math.round(share)}%</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-slate-400 transition-all group-hover:bg-accent" style={{ width: `${share}%` }} />
                </div>
              </Link>
            </li>
          )
        })}
      </ul>
    </article>
  )
}
