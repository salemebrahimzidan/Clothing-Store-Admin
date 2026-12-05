import { useEffect, useId, useRef, useState } from 'react'
import { Pencil, Plus, Trash2, X } from 'lucide-react'
import { Dropdown, Empty, ErrorNote, Page, Pagination, TableSkeleton } from '../components/ui'
import { clampPage, useFitPageSize } from '../lib/useFitPageSize'
import { centersOf, EGYPT_PLACES } from '../data/egyptPlaces'
import { deleteShippingRate, loadShippingRates, rateKey, saveShippingRate, type ShippingRate } from '../lib/shipping'
import { money } from '../lib/format'

type Draft = {
  governorate: string
  center: string
  fee: string
  previous: ShippingRate | null
}

// The dropdown needs a non-empty value for "the whole governorate".
const ALL = '__all__'
const emptyDraft = (): Draft => ({ governorate: '', center: '', fee: '', previous: null })

export default function Shipping() {
  const [rows, setRows] = useState<ShippingRate[]>([])
  const [loading, setLoading] = useState(true)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const titleId = useId()

  useEffect(() => {
    let live = true
    loadShippingRates().then((result) => {
      if (!live) return
      setRows((result.data ?? []).sort(byPlace))
      setError(result.error)
      setLoading(false)
    })
    return () => {
      live = false
    }
  }, [])

  useEffect(() => {
    if (!draft) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDraft(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [draft])

  async function remove(rate: ShippingRate) {
    if (!window.confirm(`حذف سعر الشحن لـ ${[rate.governorate, rate.center].filter(Boolean).join(' — ')}؟`)) return
    setError(null)
    setSaved(false)
    const failure = await deleteShippingRate(rate)
    if (failure) {
      setError(failure)
      return
    }
    setRows((current) => current.filter((row) => rateKey(row) !== rateKey(rate)))
  }

  async function submit() {
    if (!draft || busy) return
    const fee = Number(draft.fee)
    if (!draft.governorate || !draft.center) {
      setError('اختر المحافظة والمركز.')
      return
    }
    if (draft.fee.trim() === '' || !Number.isFinite(fee) || fee < 0) {
      setError('اكتب سعر الشحن رقمًا بصفر أو أكثر.')
      return
    }
    const rate: ShippingRate = { governorate: draft.governorate, center: draft.center === ALL ? '' : draft.center, fee }
    setBusy(true)
    setError(null)
    const failure = await saveShippingRate(rate, draft.previous)
    setBusy(false)
    if (failure) {
      setError(failure)
      return
    }
    setRows((current) =>
      [...current.filter((row) => rateKey(row) !== rateKey(rate) && (!draft.previous || rateKey(row) !== rateKey(draft.previous))), rate].sort(byPlace),
    )
    setSaved(true)
    setDraft(null)
  }

  const centers = draft ? centersOf(draft.governorate) : []

  // A page fills the screen; the rest go to the next page.
  const listRef = useRef<HTMLDivElement>(null)
  const pageSize = useFitPageSize(listRef, { enabled: !loading && rows.length > 0 })
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize))
  const [rawPage, setPage] = useState(1)
  const page = clampPage(String(rawPage), pageCount)
  const pageRows = rows.slice((page - 1) * pageSize, page * pageSize)

  return (
    <Page
      title="مصاريف الشحن"
      description="الأسعار هنا تظهر للعميل في السلة وصفحة الدفع وتُضاف إلى الطلب تلقائيًا. سعر المركز يسبق سعر «كل المحافظة»."
      action={
        <button type="button" className="btn btn-primary" onClick={() => { setError(null); setDraft(emptyDraft()) }}>
          <Plus size={15} /> إضافة سعر
        </button>
      }
    >
      {error && !draft ? <ErrorNote>{error}</ErrorNote> : null}
      {saved && !draft ? <p className="text-sm text-ok">تم حفظ سعر الشحن.</p> : null}

      <section className="panel overflow-hidden">
        <header className="border-b border-line px-4 py-3">
          <h2 className="panel-title">أسعار الشحن</h2>
          <p className="mt-0.5 text-xs text-muted">{loading ? 'جارٍ التحميل' : `${rows.length} سعر`}</p>
        </header>
        {loading ? <TableSkeleton rows={3} /> : rows.length === 0 ? (
          <Empty action={<button type="button" className="btn btn-primary" onClick={() => setDraft(emptyDraft())}><Plus size={15} /> إضافة سعر</button>}>
            لا توجد أسعار بعد. أضف المحافظة والمركز وسعر الشحن.
          </Empty>
        ) : (
          <>
          <div ref={listRef} className="overflow-x-auto">
            <table className="grid-table min-w-[640px]">
              <thead>
                <tr>
                  <th>المحافظة</th>
                  <th>المركز</th>
                  <th>سعر الشحن</th>
                  <th className="w-24" />
                </tr>
              </thead>
              <tbody>
                {pageRows.map((row) => (
                  <tr key={rateKey(row)}>
                    <td className="font-medium">{row.governorate}</td>
                    <td>{row.center || 'كل المحافظة'}</td>
                    <td className="tabular font-semibold">{money(row.fee)}</td>
                    <td>
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          className="btn btn-icon btn-ghost"
                          aria-label={`تعديل شحن ${row.governorate} ${row.center}`}
                          onClick={() => {
                            setError(null)
                            setDraft({ governorate: row.governorate, center: row.center || ALL, fee: String(row.fee), previous: row })
                          }}
                        >
                          <Pencil size={15} />
                        </button>
                        <button type="button" className="btn btn-icon btn-ghost !text-clay" aria-label={`حذف شحن ${row.governorate} ${row.center}`} onClick={() => remove(row)}>
                          <Trash2 size={15} />
                        </button>
                      </div>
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
            total={rows.length}
            noun="سعر"
            onPage={setPage}
          />
          </>
        )}
      </section>

      {draft ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4 backdrop-blur-[2px]" onMouseDown={() => setDraft(null)}>
          <form
            className="panel w-full max-w-md p-6 shadow-[var(--shadow-pop)]"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            onMouseDown={(event) => event.stopPropagation()}
            onSubmit={(event) => {
              event.preventDefault()
              submit()
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <h2 id={titleId} className="text-lg font-semibold">{draft.previous ? 'تعديل سعر الشحن' : 'إضافة سعر الشحن'}</h2>
              <button type="button" className="btn btn-icon btn-ghost" aria-label="إغلاق" onClick={() => setDraft(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="mt-5 space-y-4">
              <label className="block text-[13px] font-medium text-ink-2">
                المحافظة
                <div className="mt-1.5">
                  <Dropdown
                    variant="field"
                    label="المحافظة"
                    placeholder="اختر المحافظة"
                    value={draft.governorate}
                    options={EGYPT_PLACES.map((place) => ({ value: place.governorate, label: place.governorate }))}
                    onChange={(governorate) => setDraft({ ...draft, governorate, center: '' })}
                  />
                </div>
              </label>
              <label className="block text-[13px] font-medium text-ink-2">
                المركز
                <div className="mt-1.5">
                  <Dropdown
                    variant="field"
                    label="المركز"
                    placeholder={draft.governorate ? 'اختر المركز' : 'اختر المحافظة أولًا'}
                    emptyText="لا توجد مراكز"
                    disabled={!draft.governorate}
                    value={draft.center}
                    options={[{ value: ALL, label: 'كل المحافظة' }, ...centers.map((center) => ({ value: center, label: center }))]}
                    onChange={(center) => setDraft({ ...draft, center })}
                  />
                </div>
              </label>
              <label className="block text-[13px] font-medium text-ink-2">
                سعر الشحن
                <div className="mt-1.5 flex items-center overflow-hidden rounded-[10px] border border-line-strong bg-white focus-within:border-accent focus-within:shadow-[0_0_0_3px_rgba(79,70,229,0.15)]">
                  <input
                    inputMode="decimal"
                    className="w-full bg-transparent px-3 py-2 text-end tabular outline-none"
                    placeholder="0"
                    value={draft.fee}
                    onChange={(event) => setDraft({ ...draft, fee: event.target.value })}
                  />
                  <span className="border-s border-line bg-slate-50 px-3 py-2 text-xs text-muted">جنيه</span>
                </div>
              </label>
            </div>
            {error ? <div className="mt-4"><ErrorNote>{error}</ErrorNote></div> : null}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => setDraft(null)}>إلغاء</button>
              <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'جارٍ الحفظ…' : 'حفظ'}</button>
            </div>
          </form>
        </div>
      ) : null}
    </Page>
  )
}

function byPlace(a: ShippingRate, b: ShippingRate) {
  return a.governorate.localeCompare(b.governorate, 'ar') || a.center.localeCompare(b.center, 'ar')
}
