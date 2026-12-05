import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Search, ArrowUpDown, Ban, BadgeCheck, MapPin, Phone, Settings2, X } from 'lucide-react'
import CustomerPanel, { type ManagedCustomer } from '../components/CustomerPanel'
import { Empty, ErrorNote, Page, Pagination, TableSkeleton, Dropdown } from '../components/ui'
import { money, searchTerm, translateError, type Order } from '../lib/format'
import { useDebouncedParam, writeParams } from '../lib/search'
import { supabase } from '../lib/supabase'
import { clampPage, useFitPageSize } from '../lib/useFitPageSize'

type Customer = {
  key: string
  email: string | null
  name: string
  phone: string | null
  phone2: string | null
  city: string
  address: string | null
  orders: number
  spent: number
  lastOrder: string | null
  account: boolean
  confirmed: boolean
  joined: string | null
  blocked: boolean
  blockedReason: string | null
}

type Account = {
  id: string
  email: string | null
  full_name: string | null
  phone: string | null
  phone2: string | null
  city: string | null
  address: string | null
  created_at: string
  confirmed: boolean
  blocked: boolean
  blocked_reason: string | null
}

type OrderLite = Pick<Order, 'customer_name' | 'email' | 'phone' | 'city' | 'total' | 'status' | 'created_at'> & { user_id: string | null }

const shortDate = (value: string) => new Date(value).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short', year: 'numeric' })

const toManaged = (customer: Customer): ManagedCustomer => ({
  id: customer.key,
  name: customer.name,
  email: customer.email,
  phone: customer.phone,
  phone2: customer.phone2,
  city: customer.city,
  address: customer.address,
  confirmed: customer.confirmed,
  blocked: customer.blocked,
  blockedReason: customer.blockedReason,
})

export default function Customers() {
  const [rows, setRows] = useState<Customer[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useDebouncedParam(params, setParams)
  const sort = params.get('sort') === 'name' || params.get('sort') === 'orders' || params.get('sort') === 'recent' || params.get('sort') === 'joined'
    ? params.get('sort')!
    : 'spent'
  const [tick, setTick] = useState(0)
  const [managing, setManaging] = useState<string | null>(null)
  const managed = rows.find((row) => row.key === managing && row.account)
  const filtered = [...params.keys()].some((key) => key !== 'page')

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    let ignore = false
    // Every customer account, plus anyone who ordered, merged into one list.
    void Promise.all([
      client.rpc('list_customer_accounts'),
      client
        .from('orders')
        .select('user_id, customer_name, email, phone, city, total, status, created_at')
        .order('created_at', { ascending: false })
        .limit(1000),
    ]).then(([accounts, orders]) => {
      if (ignore) return
      const loadError = accounts.error ?? orders.error
      if (loadError) {
        setError(translateError(loadError))
        setLoading(false)
        return
      }
      const grouped = new Map<string, Customer>()
      for (const account of (accounts.data ?? []) as Account[]) {
        grouped.set(account.id, {
          key: account.id,
          email: account.email,
          name: account.full_name || account.email?.split('@')[0] || '—',
          phone: account.phone,
          phone2: account.phone2,
          city: account.city ?? '',
          address: account.address,
          orders: 0,
          spent: 0,
          lastOrder: null,
          account: true,
          confirmed: account.confirmed,
          joined: account.created_at,
          blocked: account.blocked,
          blockedReason: account.blocked_reason,
        })
      }
      for (const order of (orders.data ?? []) as OrderLite[]) {
        const key = order.user_id ?? (order.phone || order.email || order.customer_name).toLowerCase().replace(/\s+/g, '')
        const current = grouped.get(key) ?? {
          key,
          email: order.email,
          name: order.customer_name,
          phone: order.phone,
          phone2: null,
          city: order.city,
          address: null,
          orders: 0,
          spent: 0,
          lastOrder: null,
          account: false,
          confirmed: false,
          joined: null,
          blocked: false,
          blockedReason: null,
        }
        current.orders += 1
        if (order.status !== 'cancelled') current.spent += Number(order.total)
        if (!current.lastOrder || order.created_at > current.lastOrder) {
          current.lastOrder = order.created_at
          current.phone ||= order.phone
          current.city ||= order.city
        }
        grouped.set(key, current)
      }
      setRows([...grouped.values()])
      setLoading(false)
    })
    return () => {
      ignore = true
    }
  }, [tick])

  const visible = useMemo(() => {
    const term = searchTerm(query).toLowerCase()
    const filtered = rows.filter((customer) =>
      !term ||
      customer.name.toLowerCase().includes(term) ||
      (customer.email ?? '').toLowerCase().includes(term) ||
      (customer.phone ?? '').includes(term) ||
      customer.city.toLowerCase().includes(term) ||
      (customer.address ?? '').toLowerCase().includes(term),
    )
    return filtered.sort((a, b) => {
      if (sort === 'name') return a.name.localeCompare(b.name, 'ar')
      if (sort === 'orders') return b.orders - a.orders
      if (sort === 'recent') return (b.lastOrder ?? '').localeCompare(a.lastOrder ?? '')
      if (sort === 'joined') return (b.joined ?? '').localeCompare(a.joined ?? '')
      return b.spent - a.spent || (b.joined ?? '').localeCompare(a.joined ?? '')
    })
  }, [rows, query, sort])

  // A page fills the screen; the rest go to the next page.
  const listRef = useRef<HTMLDivElement>(null)
  const pageSize = useFitPageSize(listRef, { enabled: !loading && visible.length > 0 })
  const pageCount = Math.max(1, Math.ceil(visible.length / pageSize))
  const page = clampPage(params.get('page'), pageCount)
  const pageRows = visible.slice((page - 1) * pageSize, page * pageSize)

  function goToPage(next: number) {
    setParams((current) => writeParams(current, { page: String(next) }, { page: '1' }), { replace: true })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <Page title="العملاء" description="كل حسابات العملاء المسجلة، ومعها من طلب بدون حساب قبل إلزام الحساب.">
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      <div className="panel">
        <div className="flex flex-wrap items-center gap-2 rounded-t-[14px] border-b border-line bg-[#fbfbfc] px-3 py-2.5">
          <label className="relative min-w-52 flex-1">
            <Search size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-subtle" />
            <input className="field !min-h-9 ps-9 text-[13px]" placeholder="ابحث بالاسم أو الهاتف أو البريد أو المدينة" value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>
          <Dropdown
            label="الترتيب"
            icon={ArrowUpDown}
            value={sort}
            onChange={(next) => setParams((current) => writeParams(current, { sort: next, page: null }, { sort: 'spent' }), { replace: true })}
            options={[
              { value: 'spent', label: 'الأعلى إنفاقًا' },
              { value: 'orders', label: 'الأكثر طلبات' },
              { value: 'recent', label: 'آخر طلب' },
              { value: 'joined', label: 'الأحدث تسجيلًا' },
              { value: 'name', label: 'الاسم' },
            ]}
          />
          {filtered ? (
            <button type="button" className="inline-flex h-9 items-center gap-1 px-2 text-[13px] text-muted hover:text-ink" onClick={() => setParams({}, { replace: true })}>
              <X size={14} /> مسح
            </button>
          ) : null}
        </div>
        {loading ? <TableSkeleton /> : visible.length === 0 ? <Empty>لا يوجد عملاء مطابقون.</Empty> : (
          <>
          <div ref={listRef} className="overflow-x-auto">
          <table className="grid-table [&_td]:px-3 [&_th]:px-3">
            <thead>
              <tr>
                <th>العميل</th>
                <th>التواصل</th>
                <th>العنوان</th>
                <th>الطلبات</th>
                <th>آخر نشاط</th>
                <th><span className="sr-only">إدارة</span></th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((customer) => (
                <tr key={customer.key} className={customer.blocked ? "bg-red-50/40" : undefined}>
                  <td>
                    <div className="flex items-center gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent-soft text-sm font-bold text-accent uppercase">
                        {customer.name.slice(0, 1)}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {customer.orders ? (
                            <Link className="truncate font-semibold hover:text-accent" to={`/orders?q=${encodeURIComponent(customer.phone || customer.email || customer.name)}`}>{customer.name}</Link>
                          ) : (
                            <span className="truncate font-semibold">{customer.name}</span>
                          )}
                          {customer.blocked ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-danger-soft px-1.5 py-px text-[10.5px] font-medium text-red-700" title={customer.blockedReason ?? undefined}><Ban size={11} /> محظور</span>
                          ) : customer.account ? (
                            customer.confirmed ? (
                              <BadgeCheck size={15} className="shrink-0 text-ok" aria-label="حساب مؤكد" />
                            ) : (
                              <span className="shrink-0 rounded-full bg-warn-soft px-1.5 py-px text-[10.5px] font-medium text-gold">لم يؤكد البريد</span>
                            )
                          ) : (
                            <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-px text-[10.5px] text-muted">بدون حساب</span>
                          )}
                        </div>
                        {customer.email ? <p className="max-w-44 truncate text-xs text-muted" dir="ltr">{customer.email}</p> : null}
                      </div>
                    </div>
                  </td>
                  <td className="text-[13px]">
                    {customer.phone ? (
                      <a href={`tel:${customer.phone}`} dir="ltr" className="inline-flex items-center gap-1.5 font-medium hover:text-accent">
                        <Phone size={13} className="text-subtle" /> {customer.phone}
                      </a>
                    ) : <span className="text-subtle">—</span>}
                    {customer.phone2 ? <p className="mt-0.5 text-xs text-muted" dir="ltr">{customer.phone2}</p> : null}
                  </td>
                  <td className="text-[13px]">
                    {customer.city || customer.address ? (
                      <div className="flex max-w-40 items-start gap-1.5">
                        <MapPin size={13} className="mt-0.5 shrink-0 text-subtle" />
                        <div className="min-w-0">
                          <p className="truncate font-medium">{customer.city || '—'}</p>
                          {customer.address && customer.address !== customer.city ? <p className="truncate text-xs text-muted">{customer.address}</p> : null}
                        </div>
                      </div>
                    ) : <span className="text-subtle">—</span>}
                  </td>
                  <td>
                    {customer.orders ? (
                      <>
                        <p className="font-semibold tabular">{money(customer.spent)}</p>
                        <p className="text-xs text-muted tabular">{customer.orders} طلب</p>
                      </>
                    ) : (
                      <span className="whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-muted">لا طلبات بعد</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap text-xs text-muted">
                    {customer.lastOrder ? <p>آخر طلب {shortDate(customer.lastOrder)}</p> : null}
                    {customer.joined ? <p>انضم {shortDate(customer.joined)}</p> : null}
                  </td>
                  <td className="w-px">
                    {customer.account ? (
                      <button type="button" onClick={() => setManaging(customer.key)} className="btn btn-ghost !min-h-8 whitespace-nowrap px-2.5 text-[13px]">
                        <Settings2 size={14} /> إدارة
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          <Pagination
            page={page}
            pageCount={pageCount}
            from={(page - 1) * pageSize + 1}
            to={(page - 1) * pageSize + pageRows.length}
            total={visible.length}
            noun="عميل"
            onPage={goToPage}
          />
          </>
        )}
      </div>
      {managed ? (
        <CustomerPanel
          key={managed.key + String(managed.blocked)}
          customer={toManaged(managed)}
          onClose={() => setManaging(null)}
          onChanged={() => setTick((value) => value + 1)}
        />
      ) : null}
    </Page>
  )
}
