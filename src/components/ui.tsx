import { useEffect, useId, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { statusLabel } from '../lib/format'

export function Page({
  title,
  description,
  action,
  crumbs,
  children,
}: {
  title: string
  description?: string
  action?: ReactNode
  crumbs?: { label: string; to?: string }[]
  children: ReactNode
}) {
  useEffect(() => {
    document.title = `${title} · لوحة المتجر`
  }, [title])

  return (
    <section className="mx-auto flex w-full max-w-7xl flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4 pb-1">
        <div className="min-w-0">
          {crumbs && crumbs.length > 0 ? (
            <nav className="mb-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted" aria-label="المسار">
              {crumbs.map((crumb, index) => (
                <span key={`${crumb.label}-${index}`} className="inline-flex items-center gap-1.5">
                  {index > 0 ? <span aria-hidden="true" className="text-subtle">/</span> : null}
                  {crumb.to ? (
                    <Link to={crumb.to} className="hover:text-ink">{crumb.label}</Link>
                  ) : (
                    <span className="text-ink">{crumb.label}</span>
                  )}
                </span>
              ))}
            </nav>
          ) : null}
          <h1 className="text-[1.45rem] font-bold tracking-tight text-ink">{title}</h1>
          {description ? <p className="mt-1 max-w-2xl text-[13px] leading-6 text-muted">{description}</p> : null}
        </div>
        {action}
      </header>
      {children}
    </section>
  )
}

export function Spinner() {
  return (
    <div className="grid min-h-40 place-items-center" role="status">
      <span className="inline-flex items-center gap-2.5 text-[13px] text-muted">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-accent" aria-hidden="true" />
        جارٍ التحميل…
      </span>
    </div>
  )
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-red-200 bg-danger-soft px-4 py-3 text-[13px] text-clay">
      {children}
    </p>
  )
}

export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="grid place-items-center gap-3 px-4 py-14 text-center">
      <span className="grid h-11 w-11 place-items-center rounded-xl bg-paper text-subtle" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7h18M5 7l1.2 12.1A2 2 0 0 0 8.2 21h7.6a2 2 0 0 0 2-1.9L19 7M9 7V4h6v3" /></svg>
      </span>
      <p className="text-[13px] text-muted">{children}</p>
      {action}
    </div>
  )
}

export function Pill({
  tone,
  children,
}: {
  tone: 'ok' | 'muted' | 'warn' | 'gold'
  children: ReactNode
}) {
  const styles = {
    ok: 'bg-ok-soft text-ok ring-emerald-600/15',
    muted: 'bg-slate-50 text-muted ring-slate-500/15',
    warn: 'bg-danger-soft text-clay ring-red-600/15',
    gold: 'bg-warn-soft text-gold ring-amber-600/20',
  }[tone]
  return <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${styles}`}>{children}</span>
}

export function Thumb({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false)
  if (!src || failed) {
    return <span className="grid h-12 w-10 shrink-0 place-items-center rounded-lg bg-paper text-xs text-subtle ring-1 ring-line">—</span>
  }
  return (
    <img
      src={src}
      alt={alt}
      className="h-12 w-10 shrink-0 rounded-lg object-cover ring-1 ring-line"
      onError={() => setFailed(true)}
    />
  )
}

export function Field({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <label className="block text-[13px] font-medium text-ink-2">
      {label}
      <div className="mt-1.5">{children}</div>
    </label>
  )
}

export function StatusPill({ status }: { status: string }) {
  const tone = statusTones[status] ?? statusTones.pending
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${tone.pill}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} aria-hidden="true" />
      {statusLabel(status)}
    </span>
  )
}

export const statusTones: Record<string, { pill: string; dot: string }> = {
  pending: { pill: 'bg-warn-soft text-gold ring-amber-600/20', dot: 'bg-amber-500' },
  confirmed: { pill: 'bg-info-soft text-info ring-sky-600/20', dot: 'bg-sky-500' },
  shipped: { pill: 'bg-violet-soft text-violet ring-violet-600/20', dot: 'bg-violet-500' },
  delivered: { pill: 'bg-ok-soft text-ok ring-emerald-600/20', dot: 'bg-emerald-500' },
  cancelled: { pill: 'bg-slate-50 text-muted ring-slate-500/20', dot: 'bg-slate-400' },
}

export function ConfirmButton({
  label,
  title,
  body,
  onConfirm,
}: {
  label: string
  title: string
  body: string
  onConfirm: () => Promise<void>
}) {
  const titleId = useId()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  return (
    <>
      <button type="button" className="btn btn-danger" onClick={() => setOpen(true)}>
        {label}
      </button>
      {open ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4 backdrop-blur-[2px]">
          <div className="panel w-full max-w-md p-6 shadow-[var(--shadow-pop)]" role="dialog" aria-modal="true" aria-labelledby={titleId}>
            <h2 id={titleId} className="text-lg font-semibold">{title}</h2>
            <p className="mt-2 text-sm text-muted">{body}</p>
            {error ? <div className="mt-3"><ErrorNote>{error}</ErrorNote></div> : null}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)} disabled={busy}>
                تراجع
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={busy}
                onClick={() => {
                  setBusy(true)
                  setError(null)
                  void onConfirm()
                    .then(() => setOpen(false))
                    .catch((reason: Error) => setError(reason.message))
                    .finally(() => setBusy(false))
                }}
              >
                {busy ? 'جارٍ الحذف…' : 'تأكيد الحذف'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}
