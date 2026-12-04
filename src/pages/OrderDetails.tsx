import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { ErrorNote, Page, Spinner, StatusPill } from '../components/ui'
import { formatDate, money, orderStatuses, shortId, statusLabel, translateError, type Order, type OrderItem, type OrderStatus } from '../lib/format'
import { supabase } from '../lib/supabase'

export default function OrderDetails() {
  const { id } = useParams()
  const [order, setOrder] = useState<Order | null>(null)
  const [items, setItems] = useState<OrderItem[]>([])
  const [status, setStatus] = useState<OrderStatus>('pending')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)

  useEffect(() => {
    if (!id || !supabase) return
    const client = supabase
    let ignore = false
    async function load() {
      const [orderResult, itemResult] = await Promise.all([
        client.from('orders').select('*').eq('id', id).maybeSingle(),
        client.from('order_items').select('*').eq('order_id', id).order('created_at'),
      ])
      if (orderResult.error) throw new Error(translateError(orderResult.error))
      if (itemResult.error) throw new Error(translateError(itemResult.error))
      if (!orderResult.data) throw new Error('الطلب غير موجود.')
      if (ignore) return
      const next = { ...orderResult.data, total: Number(orderResult.data.total) } as Order
      setOrder(next)
      setStatus(next.status)
      setItems((itemResult.data ?? []).map((item) => ({ ...item, unit_price: Number(item.unit_price) })) as OrderItem[])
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
  }, [id])

  async function saveStatus() {
    if (!supabase || !order) return
    if (status === 'cancelled' && order.status !== 'cancelled' && order.stock_committed) {
      const confirmed = window.confirm('سيُلغى الطلب وتُعاد الكميات إلى المخزون. هل تريد المتابعة؟')
      if (!confirmed) return
    }
    setSaving(true)
    setError(null)
    setSaved(null)
    const { error: saveError } = await supabase.from('orders').update({ status }).eq('id', order.id)
    setSaving(false)
    if (saveError) {
      setError(translateError(saveError))
      return
    }
    setOrder({ ...order, status })
    setSaved('تم تحديث حالة الطلب.')
  }

  return (
    <Page
      title={order ? `طلب ${shortId(order.id)}` : 'تفاصيل الطلب'}
      description="بيانات العميل والقطع وحالة التنفيذ."
      crumbs={[{ label: 'الطلبات', to: '/orders' }, { label: order ? shortId(order.id) : '…' }]}
      action={<Link to="/orders" className="btn btn-ghost"><ArrowRight size={16} /> الطلبات</Link>}
    >
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      {loading ? <Spinner /> : null}
      {order ? (
        <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
          <article className="panel overflow-x-auto">
            <table className="grid-table min-w-[640px]">
              <thead>
                <tr>
                  <th>القطعة</th>
                  <th>المقاس</th>
                  <th>اللون</th>
                  <th>الكمية</th>
                  <th>السعر</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <tr><td colSpan={5}>لا توجد قطع محفوظة في هذا الطلب.</td></tr>
                ) : items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div className="flex items-center gap-3">
                        {item.image ? <img src={item.image} alt="" className="h-12 w-10 rounded-lg object-cover" /> : null}
                        <span>{item.product_name}</span>
                      </div>
                    </td>
                    <td>{item.size ?? '—'}</td>
                    <td>{item.color_name ?? '—'}</td>
                    <td>{item.quantity}</td>
                    <td>{money(Number(item.unit_price) * item.quantity)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </article>
          <aside className="panel space-y-4 p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">{order.customer_name}</h2>
              <StatusPill status={order.status} />
            </div>
            <dl className="space-y-2 text-sm">
              <Info label="البريد" value={order.email || '—'} />
              <Info label="الهاتف" value={order.phone || '—'} />
              <Info label="العنوان" value={`${order.address}، ${order.city}${order.postal_code ? `، ${order.postal_code}` : ''}`} />
              <Info label="الإجمالي" value={money(order.total)} />
              <Info label="التاريخ" value={formatDate(order.created_at)} />
              <Info label="ملاحظة" value={order.notes || '—'} />
            </dl>
            <label className="block text-sm font-medium">
              تحديث الحالة
              <select className="field mt-1.5" value={status} onChange={(event) => setStatus(event.target.value as OrderStatus)}>
                {orderStatuses.map((item) => <option key={item} value={item}>{statusLabel(item)}</option>)}
              </select>
            </label>
            <button type="button" className="btn btn-primary w-full" disabled={saving || status === order.status} onClick={() => void saveStatus()}>
              {saving ? 'جارٍ الحفظ…' : 'حفظ الحالة'}
            </button>
            {saved ? <p className="text-sm text-ok">{saved}</p> : null}
          </aside>
        </div>
      ) : null}
    </Page>
  )
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="text-end">{value}</dd>
    </div>
  )
}
