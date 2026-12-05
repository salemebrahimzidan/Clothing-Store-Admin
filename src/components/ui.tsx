import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Check, ChevronDown, ChevronLeft, ChevronRight, Shirt, type LucideIcon } from 'lucide-react'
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

export function TableSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div role="status" aria-live="polite" aria-label="جارٍ التحميل">
      <span className="sr-only">جارٍ التحميل…</span>
      <div className="h-0.5 overflow-hidden bg-accent-soft">
        <span className="skeleton block h-full w-1/3 rounded-none" />
      </div>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-4 border-b border-[#f1f2f4] px-4 py-3.5 last:border-b-0">
          <span className="skeleton h-12 w-10 shrink-0 rounded-lg" />
          <span className="min-w-0 flex-1">
            <span className="skeleton h-3.5 w-[42%] max-w-56" />
            <span className="skeleton mt-2 h-2.5 w-[24%] max-w-32" />
          </span>
          <span className="skeleton hidden h-3 w-16 sm:block" />
          <span className="skeleton hidden h-6 w-16 rounded-full md:block" />
          <span className="skeleton h-3 w-14" />
        </div>
      ))}
    </div>
  )
}

// Full-screen loading splash, the same one index.html shows on open/refresh
// (its styles live there), so the hand-off from page load to app is seamless.
export function SplashScreen() {
  return (
    <div className="app-splash" role="status">
      <span className="app-splash__orb app-splash__orb--a" />
      <span className="app-splash__orb app-splash__orb--b" />
      <div className="app-splash__inner" aria-hidden="true">
        <div className="app-splash__mark">
          <div className="app-splash__tile">
            <Shirt strokeWidth={1.8} />
          </div>
        </div>
        <p className="app-splash__name">Clothing Store</p>
      </div>
      <span className="app-splash__label">جارٍ التحميل…</span>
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

export function OrderCode({ code }: { code: string }) {
  return (
    <span
      dir="ltr"
      className="inline-flex items-center rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-[12.5px] font-semibold tracking-[0.12em] text-white shadow-[0_1px_2px_rgba(15,23,42,0.18)]"
    >
      <span className="me-1 text-[11px] tracking-normal text-white/45">#</span>
      {code}
    </span>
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

export function Switch({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation()
        onChange(!checked)
      }}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
        checked ? 'bg-accent' : 'bg-slate-300'
      }`}
    >
      <span
        className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-all ${checked ? 'start-[18px]' : 'start-0.5'}`}
      />
    </button>
  )
}

export function ConfirmButton({
  label,
  title,
  body,
  onConfirm,
  className = 'btn btn-danger',
  confirmLabel = 'تأكيد الحذف',
  confirmClassName = 'btn btn-danger',
  children,
}: {
  label: string
  title: string
  body: string
  onConfirm: () => Promise<void>
  className?: string
  confirmLabel?: string
  confirmClassName?: string
  children?: ReactNode
}) {
  const titleId = useId()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  return (
    <>
      <button
        type="button"
        className={className}
        aria-label={label}
        title={label}
        onClick={(event) => {
          event.stopPropagation()
          setOpen(true)
        }}
      >
        {children ?? label}
      </button>
      {open ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4 backdrop-blur-[2px]" onClick={(event) => event.stopPropagation()}>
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
                className={confirmClassName}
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
                {busy ? 'جارٍ التنفيذ…' : confirmLabel}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}

// Page controls under a long list: range text plus previous / numbered / next
// buttons. Pages are 1-based. In RTL, "previous" points right.
export function Pagination({
  page,
  pageCount,
  from,
  to,
  total,
  noun,
  onPage,
}: {
  page: number
  pageCount: number
  from: number
  to: number
  total: number
  noun: string
  onPage: (page: number) => void
}) {
  // Current page with up to two neighbours each side, plus first and last.
  const numbers: (number | 'gap')[] = []
  for (let n = 1; n <= pageCount; n++) {
    if (n === 1 || n === pageCount || Math.abs(n - page) <= 2) numbers.push(n)
    else if (numbers[numbers.length - 1] !== 'gap') numbers.push('gap')
  }
  const button = 'grid h-8 min-w-8 place-items-center rounded-lg px-2 text-[13px] tabular transition'

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
      <p className="text-xs text-muted">
        عرض <span className="font-semibold text-ink tabular">{from}–{to}</span> من <span className="tabular">{total}</span> {noun}
      </p>
      {pageCount > 1 ? (
        <nav className="flex items-center gap-1" aria-label="الصفحات">
          <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} className={`${button} border border-line text-muted hover:bg-slate-50 hover:text-ink disabled:pointer-events-none disabled:opacity-40`} aria-label="الصفحة السابقة">
            <ChevronRight size={15} />
          </button>
          {numbers.map((n, index) =>
            n === 'gap' ? (
              <span key={`gap-${index}`} className="px-1 text-subtle">…</span>
            ) : (
              <button
                key={n}
                type="button"
                onClick={() => onPage(n)}
                aria-current={n === page ? 'page' : undefined}
                className={`${button} ${n === page ? 'bg-accent font-semibold text-white shadow-sm' : 'text-ink-2 hover:bg-slate-100'}`}
              >
                {n}
              </button>
            ),
          )}
          <button type="button" disabled={page >= pageCount} onClick={() => onPage(page + 1)} className={`${button} border border-line text-muted hover:bg-slate-50 hover:text-ink disabled:pointer-events-none disabled:opacity-40`} aria-label="الصفحة التالية">
            <ChevronLeft size={15} />
          </button>
        </nav>
      ) : null}
    </div>
  )
}

export type DropdownOption = { value: string; label: string; hint?: string; swatch?: string }

// A styled select for toolbars: a button showing the current choice and a
// menu with a check on the selected option. Keyboard: arrows, Enter, Escape.
export function Dropdown({
  value,
  options,
  onChange,
  label,
  icon: Icon,
  className = '',
  variant = 'toolbar',
  placeholder = 'اختر',
  emptyText = 'لا توجد خيارات',
  disabled = false,
}: {
  value: string
  options: DropdownOption[]
  onChange: (value: string) => void
  label: string
  icon?: LucideIcon
  className?: string
  /** "field" matches form inputs: full height, placeholder, no label prefix. */
  variant?: 'toolbar' | 'field'
  placeholder?: string
  emptyText?: string
  disabled?: boolean
}) {
  const isField = variant === 'field'
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const listId = useId()
  const selected = options.find((option) => option.value === value) ?? (isField ? undefined : options[0])

  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    return () => document.removeEventListener('pointerdown', onPointer)
  }, [open])

  function show() {
    setActive(Math.max(0, options.findIndex((option) => option.value === value)))
    setOpen(true)
  }

  function choose(option: DropdownOption | undefined) {
    if (!option) return
    onChange(option.value)
    setOpen(false)
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
        event.preventDefault()
        show()
      }
      return
    }
    if (options.length === 0) {
      if (event.key === 'Escape' || event.key === 'Tab') setOpen(false)
      return
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((index) => (index + 1) % options.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((index) => (index - 1 + options.length) % options.length)
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      choose(options[active])
    } else if (event.key === 'Escape' || event.key === 'Tab') {
      setOpen(false)
    }
  }

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => (open ? setOpen(false) : show())}
        disabled={disabled}
        onKeyDown={onKeyDown}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`${label}: ${selected?.label ?? ''}`}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        className={`flex w-full items-center gap-2 border bg-white ps-3 pe-2.5 whitespace-nowrap transition disabled:cursor-not-allowed disabled:bg-slate-50 disabled:opacity-60 ${
          isField ? 'h-10 rounded-[10px] text-[13.5px]' : 'h-9 rounded-lg text-[13px]'
        } ${open ? 'border-accent ring-3 ring-accent/15' : 'border-line-strong hover:border-subtle'}`}
      >
        {Icon ? <Icon size={15} className="shrink-0 text-subtle" /> : null}
        {isField ? null : <span className="text-muted">{label}:</span>}
        {selected?.swatch ? <span className="h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-black/15" style={{ background: selected.swatch }} /> : null}
        <span className={`flex-1 truncate text-start ${selected ? 'font-medium text-ink' : 'text-subtle'}`}>{selected?.label ?? placeholder}</span>
        <ChevronDown size={15} className={`shrink-0 text-subtle transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open ? (
        <ul
          id={listId}
          role="listbox"
          aria-label={label}
          className="scroll-thin absolute end-0 top-full z-30 mt-1.5 max-h-64 min-w-full overflow-y-auto rounded-xl border border-line bg-white p-1 shadow-lg shadow-slate-900/10"
          style={{ animation: 'fade-in 0.12s both' }}
        >
          {options.length === 0 ? <li className="px-3 py-2.5 text-[13px] text-muted">{emptyText}</li> : null}
          {options.map((option, index) => {
            const isSelected = option.value === selected?.value
            return (
              <li
                key={option.value}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setActive(index)}
                // preventDefault: inside a <label> the click would otherwise re-press the button
                onClick={(event) => {
                  event.preventDefault()
                  choose(option)
                }}
                className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-[13px] whitespace-nowrap ${
                  index === active ? 'bg-slate-100 text-ink' : 'text-ink-2'
                } ${isSelected ? 'font-semibold text-accent' : ''}`}
              >
                {option.swatch ? <span className="h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-black/15" style={{ background: option.swatch }} /> : null}
                <span className="flex-1">{option.label}</span>
                {option.hint ? <span className="text-xs font-normal text-subtle">{option.hint}</span> : null}
                <Check size={15} className={isSelected ? 'text-accent' : 'invisible'} />
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}
