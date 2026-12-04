import { Ban, Check, Loader2, ShieldCheck, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { translateError } from '../lib/format'
import { supabase } from '../lib/supabase'
import { ConfirmButton } from './ui'

export type ManagedCustomer = {
  id: string
  name: string
  email: string | null
  phone: string | null
  phone2: string | null
  city: string
  address: string | null
  confirmed: boolean
  blocked: boolean
  blockedReason: string | null
}

type Props = {
  customer: ManagedCustomer
  onClose: () => void
  onChanged: () => void
}

// Side panel to edit a customer's saved details and to block / unblock the
// account. Both actions go through admin-only database functions.
export default function CustomerPanel({ customer, onClose, onChanged }: Props) {
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reason, setReason] = useState('')

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    const form = new FormData(event.currentTarget)
    const field = (key: string) => String(form.get(key) ?? '').trim()
    setSaving(true)
    setSaved(false)
    setError(null)
    const { error: saveError } = await supabase.rpc('admin_update_customer', {
      p_user_id: customer.id,
      p_full_name: field('name'),
      p_phone: field('phone'),
      p_phone2: field('phone2'),
      p_city: field('city'),
      p_address: field('address'),
    })
    setSaving(false)
    if (saveError) {
      setError(translateError(saveError))
      return
    }
    setSaved(true)
    onChanged()
  }

  async function setBlocked(blocked: boolean) {
    if (!supabase) return
    const { error: blockError } = await supabase.rpc('admin_set_customer_blocked', {
      p_user_id: customer.id,
      p_blocked: blocked,
      p_reason: blocked ? reason.trim() || null : null,
    })
    if (blockError) throw new Error(translateError(blockError))
    setReason('')
    onChanged()
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[2px]" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`إدارة العميل ${customer.name}`}
        onClick={(event) => event.stopPropagation()}
        className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
        style={{ animation: 'fade-in 0.15s both' }}
      >
        <header className="flex items-center gap-3 border-b border-line px-5 py-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent-soft font-bold text-accent uppercase">
            {customer.name.slice(0, 1)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{customer.name}</p>
            <p className="truncate text-xs text-muted" dir="ltr">{customer.email}</p>
          </div>
          <button type="button" onClick={onClose} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-slate-100 hover:text-ink" aria-label="إغلاق">
            <X size={18} />
          </button>
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {customer.blocked ? (
            <div className="rounded-xl border border-red-200 bg-danger-soft p-3.5 text-sm text-red-700">
              <p className="flex items-center gap-2 font-semibold"><Ban size={15} /> هذا الحساب محظور</p>
              <p className="mt-1 text-[13px]">لا يستطيع تسجيل الدخول ولا إرسال طلبات.{customer.blockedReason ? ` السبب: ${customer.blockedReason}` : ''}</p>
            </div>
          ) : null}

          <form id="customer-form" onSubmit={save} onInput={() => setSaved(false)} className="space-y-4">
            <h3 className="text-sm font-semibold">بيانات العميل</h3>
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-ink-2">الاسم</span>
              <input name="name" required maxLength={200} defaultValue={customer.name} className="field" />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-medium text-ink-2">الهاتف</span>
                <input name="phone" type="tel" dir="ltr" maxLength={32} pattern="\+?[0-9 \(\)\-]{6,32}" defaultValue={customer.phone ?? ''} className="field text-start" />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-medium text-ink-2">هاتف آخر</span>
                <input name="phone2" type="tel" dir="ltr" maxLength={32} pattern="\+?[0-9 \(\)\-]{6,32}" defaultValue={customer.phone2 ?? ''} className="field text-start" />
              </label>
            </div>
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-ink-2">المدينة</span>
              <input name="city" maxLength={120} defaultValue={customer.city} className="field" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-ink-2">العنوان</span>
              <textarea name="address" rows={2} maxLength={500} defaultValue={customer.address ?? ''} className="field" />
            </label>
            {error ? <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-red-700">{error}</p> : null}
          </form>

          <section className="space-y-3 border-t border-line pt-5">
            <h3 className="text-sm font-semibold">حالة الحساب</h3>
            {customer.blocked ? (
              <ConfirmButton
                label="إلغاء الحظر"
                title="إلغاء حظر العميل؟"
                body="سيتمكن العميل من تسجيل الدخول وإرسال الطلبات مرة أخرى."
                confirmLabel="إلغاء الحظر"
                confirmClassName="btn btn-primary"
                className="btn btn-ghost w-full"
                onConfirm={() => setBlocked(false)}
              >
                <ShieldCheck size={16} /> إلغاء الحظر
              </ConfirmButton>
            ) : (
              <>
                <p className="text-[13px] text-muted">الحظر يمنع العميل من تسجيل الدخول ومن إرسال أي طلب جديد. طلباته السابقة تبقى كما هي.</p>
                <input
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  maxLength={300}
                  placeholder="سبب الحظر (اختياري، يظهر لك فقط)"
                  className="field"
                />
                <ConfirmButton
                  label="حظر العميل"
                  title="حظر هذا العميل؟"
                  body="لن يستطيع تسجيل الدخول ولا إرسال طلبات حتى تلغي الحظر."
                  confirmLabel="حظر العميل"
                  className="btn btn-danger w-full"
                  onConfirm={() => setBlocked(true)}
                >
                  <Ban size={16} /> حظر العميل
                </ConfirmButton>
              </>
            )}
          </section>
        </div>

        <footer className="border-t border-line p-4">
          <button type="submit" form="customer-form" disabled={saving} className="btn btn-primary h-11 w-full">
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
            {saved ? 'تم الحفظ' : 'حفظ البيانات'}
          </button>
        </footer>
      </aside>
    </div>
  )
}
