import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Search, ArrowUpDown, Filter } from 'lucide-react'
import { Empty, ErrorNote, OrderCode, Page, StatusPill, TableSkeleton, Dropdown } from '../components/ui'
import { formatDate, money, orderNo, orderStatuses, searchTerm, shortId, statusLabel, translateError, type Order, type OrderStatus } from '../lib/format'
import { useDebouncedParam, writeParams } from '../lib/search'
import { supabase } from '../lib/supabase'

const filterDefaults = { status: 'all', sort: 'newest' }

function asStatus(value: string | null): 'all' | OrderStatus {
  return orderStatuses.includes(value as OrderStatus) ? value as OrderStatus : 'all'
}

function asSort(value: string | null) {
  return value === 'oldest' || value === 'total' ? value : 'newest'
}

export default function Orders() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useDebouncedParam(params, setParams)
  const status = asStatus(params.get('status'))
  const sort = asSort(params.get('sort'))
  const [rows, setRows] = useState<Order[]>([])
  const [numbers, setNumbers] = useState<Map<string, number>>(new Map())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const filtered = params.size > 0

  function setFilter(patch: Record<string, string>) {
    setParams((current) => writeParams(current, patch, filterDefaults), { replace: true })
  }

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    let ignore = false
    const term = searchTerm(params.get('q') ?? '')

    async function load() {
      let request = client.from('orders').select('*')
      if (term) request = request.or(`customer_name.ilike.%${term}%,email.ilike.%${term}%,phone.ilike.%${term}%`)
      if (status !== 'all') request = request.eq('status', status)
      request = sort === 'oldest'
        ? request.order('created_at')
        : sort === 'total'
          ? request.order('total', { ascending: false })
          : request.order('created_at', { ascending: false })
      const [{ data, error: loadError }, index] = await Promise.all([
        request.limit(200),
        client.from('orders').select('id').order('created_at', { ascending: true }).order('id', { ascending: true }),
      ])
      if (loadError) throw new Error(translateError(loadError))
      if (ignore) return
      setNumbers(new Map((index.data ?? []).map((row, position) => [row.id, position + 1])))
      setRows((data ?? []).map((order) => ({ ...order, total: Number(order.total) })) as Order[])
      setError(null)
    }

    void load()
      .catch((reason: Error) => {
        if (!ignore) setError(reason.message)
      })
      .finally(() => {
        if (!ignore) setLoading(false)
      })
    return () => {
      ignore = true
    }
  }, [params, status, sort])

  return (
    <Page title="الطلبات" description="تفاصيل الطلب وتحديث حالته. إلغاء الطلب يعيد الكمية إذا كانت قد خُصمت.">
      <div className="panel grid gap-3 p-3 md:grid-cols-[1.4fr_0.8fr_0.8fr]">
        <label className="relative">
          <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted" />
          <input className="field ps-9" placeholder="ابحث بالاسم أو البريد أو الهاتف" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <Dropdown
          label="الحالة"
          icon={Filter}
          value={status}
          onChange={(next) => setFilter({ status: next })}
          options={[{ value: 'all', label: 'كل الحالات' }, ...orderStatuses.map((item) => ({ value: item, label: statusLabel(item) }))]}
        />
        <Dropdown
          label="الترتيب"
          icon={ArrowUpDown}
          value={sort}
          onChange={(next) => setFilter({ sort: next })}
          options={[
            { value: 'newest', label: 'الأحدث' },
            { value: 'oldest', label: 'الأقدم' },
            { value: 'total', label: 'الأعلى قيمة' },
          ]}
        />
      </div>
      <div className="flex items-center justify-between text-sm text-muted">
        <p>{loading ? 'جارٍ جلب الطلبات' : `${rows.length} طلب`}</p>
        {filtered ? (
          <button type="button" className="text-olive" onClick={() => setParams({}, { replace: true })}>مسح التصفية</button>
        ) : null}
      </div>
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      <div className="panel overflow-x-auto">
        {loading ? <TableSkeleton /> : rows.length === 0 ? (
          <Empty action={filtered ? <button type="button" className="btn btn-ghost" onClick={() => setParams({}, { replace: true })}>عرض كل الطلبات</button> : undefined}>
            {filtered ? 'لا توجد طلبات مطابقة.' : 'لا توجد طلبات بعد.'}
          </Empty>
        ) : (
          <table className="grid-table min-w-[760px]">
            <thead>
              <tr>
                <th>الطلب</th>
                <th>العميل</th>
                <th>المدينة</th>
                <th>الإجمالي</th>
                <th>الحالة</th>
                <th>التاريخ</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((order) => (
                <tr key={order.id} className="cursor-pointer" onClick={() => navigate(`/orders/${order.id}`)}>
                  <td>
                    <OrderCode code={numbers.has(order.id) ? orderNo(numbers.get(order.id) ?? 1) : shortId(order.id)} />
                  </td>
                  <td>
                    <p>{order.customer_name}</p>
                    <p className="text-xs text-muted" dir="ltr">{order.phone || order.email || '—'}</p>
                  </td>
                  <td>{order.city}</td>
                  <td>{money(order.total)}</td>
                  <td><StatusPill status={order.status as OrderStatus} /></td>
                  <td className="text-sm text-muted">{formatDate(order.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Page>
  )
}
