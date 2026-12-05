import { useEffect, useMemo, useState } from 'react'
import { ErrorNote, Page } from '../components/ui'
import { money, translateError } from '../lib/format'
import { supabase } from '../lib/supabase'

const DAYS = 14

type Day = { day: Date; orders: number; revenue: number }

function startOfDay(date: Date) {
  const copy = new Date(date)
  copy.setHours(0, 0, 0, 0)
  return copy
}

export default function Reports() {
  const [daily, setDaily] = useState<Day[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    document.title = 'الطلبات اليومية · لوحة المتجر'
    if (!supabase) return
    let ignore = false
    const since = startOfDay(new Date(Date.now() - (DAYS - 1) * 86_400_000))
    void supabase
      .from('orders')
      .select('created_at, total, status')
      .gte('created_at', since.toISOString())
      .then(({ data, error: loadError }) => {
        if (ignore) return
        if (loadError) {
          setError(translateError(loadError))
          return
        }
        const days: Day[] = Array.from({ length: DAYS }, (_, index) => ({
          day: new Date(since.getTime() + index * 86_400_000),
          orders: 0,
          revenue: 0,
        }))
        for (const row of data ?? []) {
          const bucket = days[Math.floor((startOfDay(new Date(row.created_at)).getTime() - since.getTime()) / 86_400_000)]
          if (!bucket) continue
          bucket.orders += 1
          if (row.status !== 'cancelled') bucket.revenue += Number(row.total)
        }
        setDaily(days)
      })
    return () => {
      ignore = true
    }
  }, [])

  return (
    <Page title="الطلبات اليومية" description="عدد الطلبات والمبيعات في كل يوم خلال آخر 14 يومًا.">
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      {!daily && !error ? <div className="panel h-80 animate-pulse" role="status" aria-label="جارٍ التحميل" /> : null}
      {daily ? <OrdersChart daily={daily} /> : null}
    </Page>
  )
}

function OrdersChart({ daily }: { daily: Day[] }) {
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
