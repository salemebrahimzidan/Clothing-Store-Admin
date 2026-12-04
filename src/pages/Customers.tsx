import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Search } from 'lucide-react'
import { Empty, ErrorNote, Page, Spinner } from '../components/ui'
import { formatDate, money, searchTerm, translateError, type Order } from '../lib/format'
import { useDebouncedParam, writeParams } from '../lib/search'
import { supabase } from '../lib/supabase'

type Customer = {
  key: string
  email: string | null
  name: string
  phone: string | null
  city: string
  orders: number
  spent: number
  lastOrder: string
}

export default function Customers() {
  const [rows, setRows] = useState<Customer[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useDebouncedParam(params, setParams)
  const sort = params.get('sort') === 'name' || params.get('sort') === 'orders' || params.get('sort') === 'recent'
    ? params.get('sort')!
    : 'spent'
  const filtered = params.size > 0

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    let ignore = false
    void client
      .from('orders')
      .select('customer_name, email, phone, city, total, status, created_at')
      .order('created_at', { ascending: false })
      .limit(1000)
      .then(({ data, error: loadError }) => {
        if (ignore) return
        if (loadError) {
          setError(translateError(loadError))
          setLoading(false)
          return
        }
        const grouped = new Map<string, Customer>()
        for (const order of (data ?? []) as Pick<Order, 'customer_name' | 'email' | 'phone' | 'city' | 'total' | 'status' | 'created_at'>[]) {
          const key = (order.phone || order.email || order.customer_name).toLowerCase().replace(/s+/g, '')
          const current = grouped.get(key) ?? {
            key,
            email: order.email,
            name: order.customer_name,
            phone: order.phone,
            city: order.city,
            orders: 0,
            spent: 0,
            lastOrder: order.created_at,
          }
          current.orders += 1
          if (order.status !== 'cancelled') current.spent += Number(order.total)
          if (order.created_at > current.lastOrder) {
            current.lastOrder = order.created_at
            current.name = order.customer_name
            current.phone = order.phone
            current.city = order.city
          }
          grouped.set(key, current)
        }
        setRows([...grouped.values()])
        setLoading(false)
      })
    return () => {
      ignore = true
    }
  }, [])

  const visible = useMemo(() => {
    const term = searchTerm(query).toLowerCase()
    const filtered = rows.filter((customer) =>
      !term ||
      customer.name.toLowerCase().includes(term) ||
      (customer.email ?? '').toLowerCase().includes(term) ||
      (customer.phone ?? '').includes(term) ||
      customer.city.toLowerCase().includes(term),
    )
    return filtered.sort((a, b) => {
      if (sort === 'name') return a.name.localeCompare(b.name, 'ar')
      if (sort === 'orders') return b.orders - a.orders
      if (sort === 'recent') return b.lastOrder.localeCompare(a.lastOrder)
      return b.spent - a.spent
    })
  }, [rows, query, sort])

  return (
    <Page title="العملاء" description="مجمّعون من الطلبات المحفوظة. لا توجد حسابات عملاء منفصلة في القاعدة الحالية.">
      <div className="panel grid gap-3 p-3 md:grid-cols-[1.4fr_0.8fr]">
        <label className="relative">
          <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted" />
          <input className="field ps-9" placeholder="ابحث بالاسم أو الهاتف أو البريد أو المدينة" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <select className="field" value={sort} onChange={(event) => setParams((current) => writeParams(current, { sort: event.target.value }, { sort: 'spent' }), { replace: true })}>
          <option value="spent">الأعلى إنفاقًا</option>
          <option value="orders">الأكثر طلبات</option>
          <option value="recent">آخر طلب</option>
          <option value="name">الاسم</option>
        </select>
      </div>
      <div className="flex items-center justify-between text-sm text-muted">
        <p>{loading ? 'جارٍ التحميل…' : `${visible.length} عميل`}</p>
        {filtered ? (
          <button type="button" className="text-olive" onClick={() => setParams({}, { replace: true })}>مسح التصفية</button>
        ) : null}
      </div>
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      <div className="panel overflow-x-auto">
        {loading ? <Spinner /> : visible.length === 0 ? <Empty>لا يوجد عملاء مطابقون.</Empty> : (
          <table className="grid-table min-w-[720px]">
            <thead>
              <tr>
                <th>العميل</th>
                <th>الهاتف</th>
                <th>المدينة</th>
                <th>الطلبات</th>
                <th>الإنفاق</th>
                <th>آخر طلب</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((customer) => (
                <tr key={customer.key}>
                  <td>
                    <Link className="font-medium" to={`/orders?q=${encodeURIComponent(customer.phone || customer.email || customer.name)}`}>{customer.name}</Link>
                    {customer.email ? <p className="text-xs text-muted">{customer.email}</p> : null}
                  </td>
                  <td>{customer.phone || '—'}</td>
                  <td>{customer.city}</td>
                  <td>{customer.orders}</td>
                  <td>{money(customer.spent)}</td>
                  <td className="text-sm text-muted">{formatDate(customer.lastOrder)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Page>
  )
}
