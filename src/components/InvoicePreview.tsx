import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { Printer, X } from 'lucide-react'
import { formatDate, money, type Order, type OrderItem } from '../lib/format'

type Props = {
  order: Order
  items: OrderItem[]
  invoiceNo: string
  district?: string | null
  building?: string | null
  addressDetails?: string | null
  secondPhone?: string | null
  notes?: string | null
  onClose: () => void
}

export function InvoicePreview({ order, items, invoiceNo, district, building, addressDetails, secondPhone, notes, onClose }: Props) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [onClose])

  const subtotal = items.reduce((sum, item) => sum + item.unit_price * item.quantity, 0)
  const pieces = items.reduce((sum, item) => sum + item.quantity, 0)
  const shipping = order.shipping_fee == null ? null : Number(order.shipping_fee)
  const due = subtotal + (shipping ?? 0)
  const addressLines = [
    order.address,
    district,
    building ? `مبنى ${building}` : '',
    addressDetails,
    [order.city, order.postal_code].filter(Boolean).join(' — '),
  ]
    .map((line) => (line ?? '').trim())
    .filter(Boolean)

  return createPortal(
    <div id="invoice-root" className="fixed inset-0 z-[80] overflow-auto bg-slate-800/70">
      <div className="invoice-toolbar sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-white/10 bg-slate-900 px-4 py-3 text-white">
        <div className="min-w-0">
          <p className="text-sm font-medium">معاينة الفاتورة</p>
          {shipping == null ? (
            <Link to="/shipping" onClick={onClose} className="text-xs text-amber-200 underline">
              لم يُسجَّل شحن لهذا الطلب — أسعار الشحن
            </Link>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="btn !border-white/25 !bg-white/10 !text-white hover:!bg-white/20" onClick={onClose}>
            <X size={15} /> إغلاق
          </button>
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>
            <Printer size={15} /> طباعة
          </button>
        </div>
      </div>

      <article className="invoice-sheet mx-auto my-8 w-[min(820px,calc(100%-2rem))] bg-white px-8 py-10 text-ink shadow-[0_24px_60px_rgba(15,23,42,0.35)] sm:px-12 sm:py-12">
        <header className="flex items-start justify-between gap-6 border-b-2 border-ink pb-5">
          <div>
            <p className="text-[22px] font-bold leading-none">متجر الملابس</p>
            <p className="mt-1 font-mono text-[12px] tracking-[0.18em] text-muted" dir="ltr">
              CLOTHING STORE
            </p>
          </div>
          <div className="text-end">
            <p className="flex justify-end gap-[0.42em] font-mono text-[26px] font-semibold leading-none tracking-normal text-ink" dir="ltr">
              {'INVOICE'.split('').map((letter, index) => (
                <span key={index}>{letter}</span>
              ))}
            </p>
            <p className="mt-2 text-sm font-medium text-muted">فاتورة مبيعات</p>
          </div>
        </header>

        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          <section>
            <p className="text-[11px] font-semibold tracking-wide text-muted">فاتورة إلى</p>
            <p className="mt-1 text-lg font-bold">{order.customer_name}</p>
            <div className="mt-2 space-y-0.5 text-sm text-ink-2">
              {order.phone ? (
                <p>
                  <span className="text-muted">الهاتف </span>
                  <span dir="ltr" className="font-medium text-ink">{order.phone}</span>
                </p>
              ) : null}
              {secondPhone ? (
                <p>
                  <span className="text-muted">رقم آخر </span>
                  <span dir="ltr" className="font-medium text-ink">{secondPhone}</span>
                </p>
              ) : null}
              {addressLines.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          </section>

          <dl className="space-y-2 text-sm sm:justify-self-end sm:text-end">
            <div>
              <dt className="text-[11px] font-semibold text-muted">رقم الفاتورة</dt>
              <dd className="font-mono text-xl font-bold tracking-[0.14em]" dir="ltr">#{invoiceNo}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold text-muted">التاريخ</dt>
              <dd className="font-medium">{formatDate(order.created_at)}</dd>
            </div>
          </dl>
        </div>

        <table className="mt-8 w-full border-collapse text-sm">
          <thead>
            <tr className="bg-ink text-white">
              <th className="w-10 px-3 py-2.5 text-center font-medium">#</th>
              <th className="px-3 py-2.5 text-start font-medium">المنتج</th>
              <th className="w-16 px-3 py-2.5 text-center font-medium">الكمية</th>
              <th className="w-28 px-3 py-2.5 text-end font-medium">سعر الوحدة</th>
              <th className="w-28 px-3 py-2.5 text-end font-medium">المجموع</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={5} className="border-b border-line px-3 py-6 text-center text-muted">لا توجد قطع في هذا الطلب.</td>
              </tr>
            ) : (
              items.map((item, index) => {
                const details = [item.color_name ? `اللون: ${item.color_name}` : '', item.size ? `المقاس: ${item.size}` : ''].filter(Boolean)
                return (
                  <tr key={item.id} className="border-b border-line">
                    <td className="px-3 py-3 text-center text-muted">{index + 1}</td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-3">
                        {item.image ? <img src={item.image} alt="" className="h-12 w-10 shrink-0 rounded-md object-cover" /> : null}
                        <div className="min-w-0">
                          <p className="font-semibold">{item.product_name}</p>
                          {details.length ? <p className="text-xs text-muted">{details.join(' · ')}</p> : null}
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-center tabular">{item.quantity}</td>
                    <td className="px-3 py-3 text-end tabular">{money(item.unit_price)}</td>
                    <td className="px-3 py-3 text-end font-semibold tabular">{money(item.unit_price * item.quantity)}</td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>

        <div className="mt-6 flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-xs text-sm">
            <p className="text-[11px] font-semibold text-muted">طريقة الدفع</p>
            <p className="mt-1 font-semibold">الدفع نقدًا عند الاستلام</p>
            <p className="mt-3 text-[11px] font-semibold text-muted">عدد القطع</p>
            <p className="mt-1 font-medium tabular">{pieces} قطعة</p>
            {notes ? (
              <>
                <p className="mt-3 text-[11px] font-semibold text-muted">ملاحظات</p>
                <p className="mt-1 whitespace-pre-line text-ink-2">{notes}</p>
              </>
            ) : null}
          </div>
          <table className="w-full max-w-[280px] text-sm">
            <tbody>
              <tr>
                <td className="py-1.5 text-muted">المجموع الفرعي</td>
                <td className="py-1.5 text-end font-medium tabular">{money(subtotal)}</td>
              </tr>
              <tr>
                <td className="py-1.5 text-muted">
                  مصاريف الشحن
                  <span className="mt-0.5 block text-[11px]">{[order.city, district].filter(Boolean).join(' — ')}</span>
                </td>
                <td className="py-1.5 text-end align-top font-medium tabular">{shipping == null ? 'لم تُحدد' : money(shipping)}</td>
              </tr>
              <tr>
                <td className="border-t-2 border-ink pt-3 text-base font-bold">الإجمالي</td>
                <td className="border-t-2 border-ink pt-3 text-end text-base font-bold tabular">{money(due)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <footer className="mt-12 border-t border-line pt-4 text-center text-sm text-muted">
          شكرًا لتسوقك من متجر الملابس
        </footer>
      </article>
    </div>,
    document.body,
  )
}
