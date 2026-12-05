import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowRight, CalendarClock, MapPin, Phone, PhoneForwarded, Trash2, XCircle, Check, Truck, PackageCheck, Loader2, Map as MapIcon, ExternalLink, Building2, StickyNote, Printer, User } from 'lucide-react'
import { InvoicePreview } from '../components/InvoicePreview'
import { ConfirmButton, ErrorNote, Page, StatusPill, TableSkeleton } from '../components/ui'
import { formatDate, money, shortId, statusLabel, translateError, type Order, type OrderItem, type OrderStatus } from '../lib/format'
import { supabase } from '../lib/supabase'

export default function OrderDetails() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [order, setOrder] = useState<Order | null>(null)
  const [items, setItems] = useState<OrderItem[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const [paperNo, setPaperNo] = useState<string | null>(null)
  const [openingPaper, setOpeningPaper] = useState(false)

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

  // Status only moves forward; the database enforces the same rule.
  async function saveStatus(status: OrderStatus) {
    if (!supabase || !order) return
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
    setSaved(`تم تحديث الحالة إلى «${statusLabel(status)}».`)
  }

  async function openPaper() {
    if (!order || openingPaper) return
    setOpeningPaper(true)
    const number = (await invoiceNumber(order)) || shortId(order.id)
    setOpeningPaper(false)
    setPaperNo(number)
  }

  async function deleteOrder() {
    if (!supabase || !order) return
    setError(null)
    // Deleting a non-cancelled order returns its pieces to stock (database trigger).
    const { error: deleteError } = await supabase.from('orders').delete().eq('id', order.id)
    if (deleteError) {
      setError(translateError(deleteError))
      return
    }
    navigate('/orders', { replace: true })
  }

  const flow: OrderStatus[] = ['pending', 'confirmed', 'shipped', 'delivered']
  const nextStep = order ? NEXT_STEP[order.status] : undefined
  const canCancel = order ? ['pending', 'confirmed', 'shipped'].includes(order.status) : false
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0)
  const notes = splitNotes(order?.notes ?? null)
  const { secondPhone, rest: extraNotes } = notes
  // The location columns win when they exist; older orders keep it in the notes.
  const pin =
    order?.latitude != null && order?.longitude != null ? { lat: Number(order.latitude), lng: Number(order.longitude) } : notes.pin
  const district = order?.district || notes.district
  const building = order?.building || notes.building
  const addressDetails = order?.address_details || notes.details

  return (
    <Page
      title={order ? `طلب #${shortId(order.id)}` : 'تفاصيل الطلب'}
      description="بيانات العميل والقطع وحالة التنفيذ."
      crumbs={[{ label: 'الطلبات', to: '/orders' }, { label: order ? `#${shortId(order.id)}` : '…' }]}
      action={
        <div className="flex items-center gap-2">
          {order ? (
            <button type="button" className="btn btn-primary" disabled={openingPaper} onClick={() => void openPaper()}>
              <Printer size={15} /> طباعة
            </button>
          ) : null}
          {order ? (
            <ConfirmButton
              label="حذف الطلب"
              title={`حذف الطلب ${shortId(order.id)}؟`}
              body={order.status === 'cancelled' ? 'سيُحذف الطلب وقطعه نهائيًا، ولا يمكن التراجع.' : 'سيُحذف الطلب وقطعه نهائيًا وتُعاد الكميات إلى المخزون. لا يمكن التراجع.'}
              onConfirm={deleteOrder}
              className="btn btn-ghost !text-clay"
            >
              <Trash2 size={15} /> حذف
            </ConfirmButton>
          ) : null}
          <Link to="/orders" className="btn btn-ghost"><ArrowRight size={16} /> الطلبات</Link>
        </div>
      }
    >
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      {loading ? <div className="panel overflow-hidden"><TableSkeleton rows={4} /></div> : null}
      {order ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
          <div className="space-y-4">
            {/* Status progress */}
            <section className="panel p-5">
              {order.status === 'cancelled' ? (
                <p className="flex items-center gap-2 text-sm font-medium text-clay">
                  <XCircle size={18} /> هذا الطلب ملغي{order.stock_committed ? '' : '، وأُعيدت كمياته إلى المخزون'}.
                </p>
              ) : (
                <ol className="grid grid-cols-4 gap-2">
                  {flow.map((step, index) => {
                    const reached = index <= flow.indexOf(order.status)
                    return (
                      <li key={step} className="min-w-0">
                        <div className={`h-1.5 rounded-full ${reached ? 'bg-accent' : 'bg-line'}`} />
                        <p className={`mt-2 truncate text-xs font-medium ${reached ? 'text-ink' : 'text-subtle'}`}>{statusLabel(step)}</p>
                      </li>
                    )
                  })}
                </ol>
              )}
            </section>

            {/* Items */}
            <section className="panel">
              <header className="panel-header">
                <h2 className="panel-title">القطع</h2>
                <span className="text-sm text-muted tabular">{itemCount} قطعة</span>
              </header>
              {items.length === 0 ? (
                <p className="p-5 text-sm text-muted">لا توجد قطع محفوظة في هذا الطلب.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {items.map((item) => (
                    <li key={item.id} className="flex items-center gap-4 p-4">
                      <div className="h-16 w-13 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                        {item.image ? <img src={item.image} alt="" className="h-full w-full object-cover" /> : null}
                      </div>
                      <div className="min-w-0 flex-1">
                        {item.product_id ? (
                          <Link to={`/products/${item.product_id}`} className="font-medium hover:text-accent">{item.product_name}</Link>
                        ) : (
                          <p className="font-medium">{item.product_name}</p>
                        )}
                        <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
                          {item.color_name ? <span className="rounded-md bg-slate-100 px-2 py-0.5 text-ink-2">اللون: {item.color_name}</span> : null}
                          {item.size ? <span className="rounded-md bg-slate-100 px-2 py-0.5 text-ink-2">المقاس: {item.size}</span> : null}
                        </div>
                      </div>
                      <div className="shrink-0 text-end">
                        <p className="font-semibold tabular">{money(Number(item.unit_price) * item.quantity)}</p>
                        <p className="text-xs text-muted tabular">{item.quantity} × {money(Number(item.unit_price))}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {order.shipping_fee != null ? (
                <div className="flex items-center justify-between border-t border-line px-5 py-3 text-sm">
                  <span className="text-muted">مصاريف الشحن</span>
                  <span className="font-medium tabular">{money(Number(order.shipping_fee))}</span>
                </div>
              ) : null}
              <footer className="flex items-center justify-between border-t border-line bg-slate-50/60 px-5 py-4">
                <span className="font-semibold">الإجمالي</span>
                <span className="text-lg font-bold tabular">{money(order.total)}</span>
              </footer>
            </section>

            {extraNotes ? (
              <section className="panel p-5">
                <h2 className="panel-title mb-2">ملاحظات العميل</h2>
                <p className="whitespace-pre-line text-sm text-ink-2">{extraNotes}</p>
              </section>
            ) : null}
          </div>

          <aside className="space-y-4 lg:sticky lg:top-20">
            <section className="panel space-y-3 p-5">
              <div className="flex items-center justify-between">
                <h2 className="panel-title">حالة الطلب</h2>
                <StatusPill status={order.status} />
              </div>
              {nextStep ? (
                <ConfirmButton
                  label={nextStep.label}
                  title={`${nextStep.label}؟`}
                  body={`ستتغير الحالة إلى «${statusLabel(nextStep.status)}». لا يمكن الرجوع إلى حالة سابقة بعد ذلك.`}
                  onConfirm={() => saveStatus(nextStep.status)}
                  confirmLabel={nextStep.label}
                  confirmClassName="btn btn-primary"
                  className="btn btn-primary w-full"
                >
                  {saving ? <Loader2 size={15} className="animate-spin" /> : <nextStep.icon size={16} />}
                  {nextStep.label}
                </ConfirmButton>
              ) : null}
              {canCancel ? (
                <ConfirmButton
                  label="إلغاء الطلب"
                  title="إلغاء الطلب؟"
                  body={order.stock_committed ? 'سيُلغى الطلب نهائيًا وتُعاد الكميات إلى المخزون. لا يمكن إعادة فتحه.' : 'سيُلغى الطلب نهائيًا. لا يمكن إعادة فتحه.'}
                  onConfirm={() => saveStatus('cancelled')}
                  confirmLabel="إلغاء الطلب"
                  className="btn btn-ghost w-full !text-clay"
                >
                  <XCircle size={16} /> إلغاء الطلب
                </ConfirmButton>
              ) : null}
              {!nextStep && !canCancel ? (
                <p className="rounded-lg bg-slate-50 px-3 py-2.5 text-sm text-muted">
                  {order.status === 'delivered' ? 'تم تسليم الطلب. هذه حالة نهائية.' : 'الطلب ملغي. هذه حالة نهائية.'}
                </p>
              ) : (
                <p className="text-xs text-muted">تتقدم الحالة خطوة واحدة للأمام ولا يمكن إرجاعها.</p>
              )}
              {saved ? <p className="text-sm text-ok">{saved}</p> : null}
            </section>

            <section className="panel p-5">
              <dl className="space-y-3 text-sm">
                <Info icon={<User size={15} />} label="الاسم" value={order.customer_name} />
                <Info icon={<Phone size={15} />} label="الهاتف" value={order.phone ? <a href={`tel:${order.phone}`} dir="ltr" className="font-medium hover:text-accent">{order.phone}</a> : '—'} />
                {secondPhone ? (
                  <Info icon={<PhoneForwarded size={15} />} label="رقم آخر" value={<a href={`tel:${secondPhone}`} dir="ltr" className="font-medium hover:text-accent">{secondPhone}</a>} />
                ) : null}
                <Info icon={<MapPin size={15} />} label="العنوان" value={`${order.address}، ${order.city}${order.postal_code ? `، ${order.postal_code}` : ''}`} />
                {district ? <Info icon={<MapPin size={15} />} label="الحي / المنطقة" value={district} /> : null}
                {building ? <Info icon={<Building2 size={15} />} label="رقم المبنى" value={building} /> : null}
                {addressDetails ? <Info icon={<StickyNote size={15} />} label="تفاصيل العنوان" value={addressDetails} /> : null}
                {pin ? (
                  <div className="overflow-hidden rounded-xl border border-line">
                    <iframe
                      title="موقع التوصيل"
                      loading="lazy"
                      className="h-44 w-full"
                      src={`https://www.openstreetmap.org/export/embed.html?bbox=${pin.lng - 0.004},${pin.lat - 0.003},${pin.lng + 0.004},${pin.lat + 0.003}&layer=mapnik&marker=${pin.lat},${pin.lng}`}
                    />
                    <a
                      href={mapsLink(pin)}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-center gap-1.5 border-t border-line py-2 text-sm font-medium text-accent hover:bg-accent-soft"
                    >
                      <MapIcon size={15} /> فتح الخريطة <ExternalLink size={13} />
                    </a>
                  </div>
                ) : null}
                <Info icon={<CalendarClock size={15} />} label="التاريخ" value={formatDate(order.created_at)} />
              </dl>
            </section>
          </aside>
        </div>
      ) : null}
      {order && paperNo ? (
        <InvoicePreview
          order={order}
          items={items}
          invoiceNo={paperNo}
          district={district}
          building={building}
          addressDetails={addressDetails}
          secondPhone={secondPhone}
          notes={extraNotes}
          onClose={() => setPaperNo(null)}
        />
      ) : null}
    </Page>
  )
}

const NEXT_STEP: Partial<Record<OrderStatus, { status: OrderStatus; label: string; icon: typeof Check }>> = {
  pending: { status: 'confirmed', label: 'تأكيد الطلب', icon: Check },
  confirmed: { status: 'shipped', label: 'تم الشحن', icon: Truck },
  shipped: { status: 'delivered', label: 'تم التسليم', icon: PackageCheck },
}

function Info({ icon, label, value }: { icon: ReactNode; label: string; value: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 text-subtle">{icon}</span>
      <div className="min-w-0">
        <dt className="text-xs text-muted">{label}</dt>
        <dd className="mt-0.5 text-ink">{value}</dd>
      </div>
    </div>
  )
}

// The storefront puts a second contact number on the first line of the notes.
const SECOND_PHONE = /^(?:رقم تواصل آخر|Second contact number):\s*(.+)$/m
// Only a plain Google Maps coordinates link is trusted, never an arbitrary URL
// from the notes. Both the old (?q=) and the current (search/?api=1&query=) forms.
const MAP_PIN =
  /^(?:الموقع على الخريطة|Map location):\s*https:\/\/www\.google\.com\/maps(?:\?q=|\/search\/\?api=1&query=)(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)\s*$/m
const DISTRICT = /^(?:الحي|District):\s*(.+)$/m
const BUILDING = /^(?:رقم المبنى|Building number):\s*(.+)$/m
const DETAILS = /^(?:تفاصيل العنوان|Address details):\s*(.+)$/m

// Google's official map link: opens the Google Maps app on phones, the site elsewhere.
function mapsLink(pin: { lat: number; lng: number }) {
  return `https://www.google.com/maps/search/?api=1&query=${pin.lat},${pin.lng}`
}

// A short, readable invoice number: the order's place in the order history
// (1st order = 0001). Orders have no number column of their own yet.
async function invoiceNumber(order: Order) {
  if (!supabase) return null
  const { count, error } = await supabase
    .from('orders')
    .select('id', { count: 'exact', head: true })
    .lt('created_at', order.created_at)
  if (error || count == null) return null
  return String(count + 1).padStart(4, '0')
}

function splitNotes(notes: string | null) {
  if (!notes) return { secondPhone: null, pin: null, district: null, building: null, details: null, rest: '' }
  let rest = notes
  const take = (pattern: RegExp) => {
    const match = rest.match(pattern)
    if (match) rest = rest.replace(match[0], '')
    return match
  }
  const phone = take(SECOND_PHONE)
  const map = take(MAP_PIN)
  const district = take(DISTRICT)
  const building = take(BUILDING)
  const details = take(DETAILS)
  return {
    secondPhone: phone ? phone[1].trim() : null,
    pin: map ? { lat: Number(map[1]), lng: Number(map[2]) } : null,
    district: district ? district[1].trim() : null,
    building: building ? building[1].trim() : null,
    details: details ? details[1].trim() : null,
    rest: rest.replace(/\n{2,}/g, '\n').trim(),
  }
}
