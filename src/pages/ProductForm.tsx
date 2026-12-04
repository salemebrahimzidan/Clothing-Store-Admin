import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowRight, Check, ExternalLink, ImagePlus, Loader2, Plus, Star, Trash2, UploadCloud, X } from 'lucide-react'
import { uploadProductImage } from '../components/ImageUpload'
import { ConfirmButton, ErrorNote, Spinner, Switch } from '../components/ui'
import { asColors, categories, categoryLabel, formatDate, money, translateError, type Category } from '../lib/format'
import { supabase } from '../lib/supabase'

type ColorDraft = { uid: string; name: string; hex: string; image: string }
type StockRecord = { id: string; size: string; color_name: string; quantity: number }

const SIZE_PRESETS: { label: string; sizes: string[] }[] = [
  { label: 'XS – XL', sizes: ['XS', 'S', 'M', 'L', 'XL'] },
  { label: 'S – XXL', sizes: ['S', 'M', 'L', 'XL', 'XXL'] },
  { label: '28 – 36', sizes: ['28', '30', '32', '34', '36'] },
  { label: 'مقاس واحد', sizes: ['One Size'] },
]

let uidCounter = 0
const newUid = () => `c${++uidCounter}`
const emptyColor = (): ColorDraft => ({ uid: newUid(), name: '', hex: '#111827', image: '' })
const cellKey = (size: string, uid: string) => `${size}\u0000${uid}`
const rowKey = (size: string, colorName: string) => `${size}\u0000${colorName}`

type Draft = {
  name: string
  nameAr: string
  slug: string
  description: string
  descriptionAr: string
  price: string
  category: Category
  image: string
  sizes: string[]
  colors: ColorDraft[]
  featured: boolean
  active: boolean
  qty: Record<string, string>
}

const blankDraft = (): Draft => ({
  name: '',
  nameAr: '',
  slug: '',
  description: '',
  descriptionAr: '',
  price: '',
  category: 'Women',
  image: '',
  sizes: [],
  colors: [emptyColor()],
  featured: false,
  active: true,
  qty: {},
})

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

export default function ProductForm() {
  const { id } = useParams()
  const navigate = useNavigate()
  const isNew = !id
  const [loading, setLoading] = useState(!isNew)
  const [found, setFound] = useState(isNew)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft>(blankDraft)
  const [baseline, setBaseline] = useState(() => JSON.stringify(blankDraft()))
  const [stockRows, setStockRows] = useState<StockRecord[]>([])
  const [meta, setMeta] = useState<{ created: string; updated: string } | null>(null)
  const [uploading, setUploading] = useState(0)
  const [lang, setLang] = useState<'ar' | 'en'>('ar')
  const [reloadKey, setReloadKey] = useState(0)
  const formRef = useRef<HTMLFormElement>(null)

  const set = useCallback(<K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }))
  }, [])
  const trackUpload = useCallback((busy: boolean) => setUploading((count) => Math.max(0, count + (busy ? 1 : -1))), [])

  useEffect(() => {
    if (!id || !supabase) return
    const client = supabase
    let ignore = false
    void Promise.all([
      client.from('products').select('*').eq('id', id).maybeSingle(),
      client.from('product_stock').select('id, size, color_name, quantity').eq('product_id', id),
    ]).then(([product, stock]) => {
      if (ignore) return
      if (product.error || !product.data) {
        setError(product.error ? translateError(product.error) : 'المنتج غير موجود.')
        setFound(false)
        setLoading(false)
        return
      }
      const data = product.data
      const colors = asColors(data.colors).map((color) => ({ uid: newUid(), name: color.name, hex: color.hex || '#111827', image: color.image || '' }))
      const rows = (stock.data ?? []) as StockRecord[]
      const qty: Record<string, string> = {}
      for (const row of rows) {
        const color = colors.find((item) => item.name === row.color_name)
        if (color) qty[cellKey(row.size, color.uid)] = String(row.quantity)
      }
      const loaded: Draft = {
        name: data.name,
        nameAr: data.name_ar ?? '',
        slug: data.slug ?? '',
        description: data.description ?? '',
        descriptionAr: data.description_ar ?? '',
        price: String(Number(data.price)),
        category: data.category,
        image: data.image,
        sizes: data.sizes ?? [],
        colors: colors.length ? colors : [emptyColor()],
        featured: Boolean(data.featured),
        active: Boolean(data.active),
        qty,
      }
      setDraft(loaded)
      setBaseline(JSON.stringify(loaded))
      setStockRows(rows)
      setMeta({ created: data.created_at, updated: data.updated_at })
      setFound(true)
      setLoading(false)
    })
    return () => {
      ignore = true
    }
  }, [id, reloadKey])

  const dirty = JSON.stringify(draft) !== baseline
  const savedDraft = JSON.parse(baseline) as Draft
  const storeBase = import.meta.env.VITE_STORE_URL?.replace(/\/$/, '')
  // Only saved, visible products have a page in the store.
  const storeLink = !isNew && storeBase && savedDraft.active ? `${storeBase}/products/${savedDraft.slug || id}` : null
  const namedColors = draft.colors.filter((color) => color.name.trim())
  const totalQty = draft.sizes.reduce(
    (sum, size) => sum + namedColors.reduce((inner, color) => inner + (Number(draft.qty[cellKey(size, color.uid)]) || 0), 0),
    0,
  )
  const optionCount = draft.sizes.length * namedColors.length
  const inStockCount = draft.sizes.reduce(
    (sum, size) => sum + namedColors.filter((color) => (Number(draft.qty[cellKey(size, color.uid)]) || 0) > 0).length,
    0,
  )

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        formRef.current?.requestSubmit()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2800)
    return () => window.clearTimeout(timer)
  }, [toast])

  function updateColor(uid: string, patch: Partial<ColorDraft>) {
    set('colors', draft.colors.map((color) => (color.uid === uid ? { ...color, ...patch } : color)))
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!supabase || saving) return
    const client = supabase
    const colors = draft.colors
      .map((color) => ({ ...color, name: color.name.trim(), image: color.image.trim() }))
      .filter((color) => color.name)
    const nameKeys = colors.map((color) => color.name.toLowerCase())
    const price = Number(draft.price)
    const cleanSlug = draft.slug.trim().toLowerCase()

    if (!draft.name.trim()) return setError('اكتب اسم المنتج بالإنجليزية (يظهر في المتجر بالإنجليزية وفي الطلبات).')
    if (!draft.image.trim()) return setError('أضف الصورة الرئيسية للمنتج.')
    if (!draft.price.trim() || Number.isNaN(price) || price < 0) return setError('اكتب سعرًا صحيحًا.')
    if (new Set(nameKeys).size !== nameKeys.length) return setError('أسماء الألوان مكررة.')
    if (cleanSlug && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(cleanSlug)) return setError('رابط المنتج يقبل حروفًا إنجليزية صغيرة وأرقامًا وشرطات فقط.')
    if (uploading > 0) return setError('انتظر حتى ينتهي رفع الصور.')

    const payload = {
      name: draft.name.trim(),
      name_ar: draft.nameAr.trim() || null,
      slug: cleanSlug || null,
      description: draft.description.trim(),
      description_ar: draft.descriptionAr.trim() || null,
      price,
      category: draft.category,
      image: draft.image.trim(),
      sizes: draft.sizes,
      colors: colors.map((color) => ({ name: color.name, ...(color.hex ? { hex: color.hex } : {}), ...(color.image ? { image: color.image } : {}) })),
      featured: draft.featured,
      active: draft.active,
    }
    const wanted = draft.sizes.flatMap((size) =>
      colors.map((color) => ({ size, color, quantity: Math.max(0, Math.floor(Number(draft.qty[cellKey(size, color.uid)]) || 0)) })),
    )
    const wantedKeys = new Set(wanted.map((option) => rowKey(option.size, option.color.name)))
    const existing = new Map(stockRows.map((row) => [rowKey(row.size, row.color_name), row]))
    const obsolete = stockRows.filter((row) => !wantedKeys.has(rowKey(row.size, row.color_name)))
    const losing = obsolete.filter((row) => row.quantity > 0)
    if (losing.length > 0) {
      const lines = losing.map((row) => `• ${row.size} / ${row.color_name}: ${row.quantity}`).join('\n')
      if (!window.confirm(`ستُحذف كميات الخيارات التي أزلتها:\n${lines}\n\nمتابعة؟`)) return
    }

    setSaving(true)
    setError(null)
    try {
      let productId = id
      if (isNew) {
        const { data, error: insertError } = await client.from('products').insert(payload).select('id').single()
        if (insertError) throw insertError
        productId = data.id
      } else {
        if (obsolete.length > 0) {
          const { error: deleteError } = await client.from('product_stock').delete().in('id', obsolete.map((row) => row.id))
          if (deleteError) throw deleteError
        }
        const { error: updateError } = await client.from('products').update(payload).eq('id', id)
        if (updateError) throw updateError
        for (const color of colors) {
          const { error: syncError } = await client
            .from('product_stock')
            .update({ color_hex: color.hex || null, image: color.image || null })
            .eq('product_id', id)
            .eq('color_name', color.name)
          if (syncError) throw syncError
        }
      }

      const inserts = wanted.filter((option) => !existing.has(rowKey(option.size, option.color.name)))
      if (inserts.length > 0) {
        const { error: insertError } = await client.from('product_stock').insert(
          inserts.map((option) => ({
            product_id: productId,
            size: option.size,
            color_name: option.color.name,
            color_hex: option.color.hex || null,
            image: option.color.image || null,
            quantity: option.quantity,
          })),
        )
        if (insertError) throw insertError
      }
      for (const option of wanted) {
        const row = existing.get(rowKey(option.size, option.color.name))
        if (row && row.quantity !== option.quantity) {
          const { error: qtyError } = await client.from('product_stock').update({ quantity: option.quantity }).eq('id', row.id)
          if (qtyError) throw qtyError
        }
      }

      if (isNew) {
        navigate(`/products/${productId}`, { replace: true, state: { saved: true } })
      } else {
        setToast('تم حفظ التغييرات')
        setReloadKey((value) => value + 1)
      }
    } catch (saveError) {
      setError(translateError(saveError as { message?: string; code?: string }))
    } finally {
      setSaving(false)
    }
  }

  async function deleteProduct() {
    const { error: deleteError } = await supabase!.from('products').delete().eq('id', id)
    if (deleteError) throw new Error(translateError(deleteError))
    navigate('/products', { replace: true })
  }

  if (loading) return <Spinner />
  if (!found) {
    return (
      <div className="mx-auto max-w-md space-y-4 py-10 text-center">
        <ErrorNote>{error ?? 'المنتج غير موجود.'}</ErrorNote>
        <Link to="/products" className="btn btn-ghost">العودة إلى المنتجات</Link>
      </div>
    )
  }

  const title = draft.nameAr.trim() || draft.name.trim() || (isNew ? 'منتج جديد' : 'منتج')

  return (
    <form ref={formRef} onSubmit={onSubmit} className="mx-auto flex w-full max-w-7xl flex-col gap-5" noValidate>
      {/* Header */}
      <div className="sticky top-16 z-10 -mx-4 border-b border-line bg-paper/90 px-4 py-3 backdrop-blur md:-mx-8 md:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <Link to="/products" className="btn btn-ghost btn-icon" aria-label="العودة إلى المنتجات" title="المنتجات">
            <ArrowRight size={16} />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted">
              <Link to="/products" className="hover:text-ink">المنتجات</Link> / {isNew ? 'جديد' : 'تفاصيل'}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-lg font-bold tracking-tight">{title}</h1>
              {!isNew ? (
                <span className={`rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${draft.active ? 'bg-ok-soft text-ok ring-emerald-600/20' : 'bg-slate-50 text-muted ring-slate-500/20'}`}>
                  {draft.active ? 'معروض' : 'مخفي'}
                </span>
              ) : null}
              {dirty ? <span className="whitespace-nowrap text-xs font-medium text-gold">● تغييرات غير محفوظة</span> : null}
            </div>
          </div>
          <div className="flex w-full items-center gap-2 sm:w-auto">
            {storeLink ? (
              <a href={storeLink} target="_blank" rel="noreferrer" className="btn btn-ghost" title="فتح صفحة المنتج في المتجر">
                <ExternalLink size={15} /> <span className="hidden sm:inline">في المتجر</span>
              </a>
            ) : null}
            {!isNew ? (
              <ConfirmButton
                label="حذف المنتج"
                title={`حذف «${title}»؟`}
                body="سيُحذف المنتج وكل كمياته. الطلبات السابقة تحتفظ بنسخة من الاسم والسعر."
                onConfirm={deleteProduct}
                className="btn btn-ghost !text-clay"
              >
                <Trash2 size={15} /> <span className="hidden sm:inline">حذف</span>
              </ConfirmButton>
            ) : null}
            {dirty && !isNew ? (
              <button type="button" className="btn btn-ghost" onClick={() => setDraft(JSON.parse(baseline) as Draft)}>تراجع</button>
            ) : null}
            <button type="submit" className="btn btn-primary min-w-28 flex-1 sm:flex-none" disabled={saving || uploading > 0 || (!dirty && !isNew)}>
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
              {saving ? 'جارٍ الحفظ…' : isNew ? 'إنشاء المنتج' : 'حفظ'}
            </button>
          </div>
        </div>
      </div>

      {error ? <ErrorNote>{error}</ErrorNote> : null}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Main column */}
        <div className="flex min-w-0 flex-col gap-5">
          <Card
            title="المعلومات الأساسية"
            action={
              <div className="flex rounded-lg border border-line-strong bg-white p-0.5 text-[12.5px]" role="tablist" aria-label="اللغة">
                {(['ar', 'en'] as const).map((item) => (
                  <button key={item} type="button" role="tab" aria-selected={lang === item} onClick={() => setLang(item)} className={`rounded-md px-2.5 py-1 font-medium ${lang === item ? 'bg-slate-900 text-white' : 'text-muted hover:text-ink'}`}>
                    {item === 'ar' ? 'العربية' : 'English'}
                  </button>
                ))}
              </div>
            }
          >
            {lang === 'ar' ? (
              <div className="grid gap-4">
                <Labeled label="اسم المنتج" hint="يظهر للعملاء عند اختيار العربية.">
                  <input className="field" value={draft.nameAr} onChange={(event) => set('nameAr', event.target.value)} placeholder="مثال: فستان كتان ملتف" />
                </Labeled>
                <Labeled label="الوصف">
                  <textarea className="field min-h-32" value={draft.descriptionAr} onChange={(event) => set('descriptionAr', event.target.value)} placeholder="الخامة، القصّة، طريقة العناية…" />
                </Labeled>
              </div>
            ) : (
              <div className="grid gap-4" dir="ltr">
                <Labeled label="Product name" required>
                  <input className="field" value={draft.name} onChange={(event) => set('name', event.target.value)} placeholder="Linen Wrap Dress" />
                </Labeled>
                <Labeled label="Description">
                  <textarea className="field min-h-32" value={draft.description} onChange={(event) => set('description', event.target.value)} />
                </Labeled>
              </div>
            )}
            {lang === 'ar' && !draft.name.trim() ? (
              <p className="mt-3 text-xs text-gold">الاسم بالإنجليزية مطلوب أيضًا. افتح تبويب English.</p>
            ) : null}
          </Card>

          <Card title="الصورة الرئيسية" subtitle="تظهر في قائمة المتجر وصفحة المنتج. JPG أو PNG أو WEBP حتى 5 ميجابايت.">
            <MainImage value={draft.image} onChange={(url) => set('image', url)} onBusy={trackUpload} />
          </Card>

          <Card title="المقاسات" subtitle="اكتب المقاس واضغط Enter، أو اختر مجموعة جاهزة.">
            <SizeChips sizes={draft.sizes} onChange={(sizes) => set('sizes', sizes)} />
          </Card>

          <Card
            title="الألوان"
            subtitle="لكل لون صورة اختيارية تظهر عند اختياره في المتجر."
            action={
              <button type="button" className="btn btn-ghost !min-h-8 text-[13px]" onClick={() => set('colors', [...draft.colors, emptyColor()])}>
                <Plus size={15} /> لون
              </button>
            }
          >
            <ul className="flex flex-col divide-y divide-slate-100">
              {draft.colors.map((color) => (
                <li key={color.uid} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                  <ColorImage value={color.image} onChange={(url) => updateColor(color.uid, { image: url })} onBusy={trackUpload} />
                  <label className="relative h-9 w-9 shrink-0 cursor-pointer overflow-hidden rounded-full ring-1 ring-black/10" title="درجة اللون" style={{ background: color.hex }}>
                    <input type="color" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" value={color.hex} onChange={(event) => updateColor(color.uid, { hex: event.target.value })} aria-label="درجة اللون" />
                  </label>
                  <input className="field flex-1" placeholder="اسم اللون، مثل Black" value={color.name} onChange={(event) => updateColor(color.uid, { name: event.target.value })} dir="auto" />
                  <span className="hidden w-20 text-xs text-subtle tabular sm:block" dir="ltr">{color.hex}</span>
                  <button
                    type="button"
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-red-50 hover:text-clay"
                    onClick={() => set('colors', draft.colors.length === 1 ? [emptyColor()] : draft.colors.filter((item) => item.uid !== color.uid))}
                    aria-label="حذف اللون"
                    title="حذف اللون"
                  >
                    <Trash2 size={16} />
                  </button>
                </li>
              ))}
            </ul>
          </Card>

          <Card
            title="المخزون"
            subtitle="الكمية لكل مقاس ولون. تُخصم تلقائيًا عند كل طلب وتعود عند الإلغاء."
            action={<span className="text-[13px] text-muted tabular">{totalQty} قطعة · {inStockCount}/{optionCount} متوفر</span>}
          >
            {optionCount === 0 ? (
              <p className="rounded-xl border border-dashed border-line-strong px-4 py-8 text-center text-[13px] text-muted">
                أضف مقاسًا ولونًا واحدًا على الأقل لتظهر خانات الكميات.
              </p>
            ) : (
              <StockMatrix
                sizes={draft.sizes}
                colors={namedColors}
                qty={draft.qty}
                onChange={(key, value) => set('qty', { ...draft.qty, [key]: value })}
                onFill={(value) => {
                  const next = { ...draft.qty }
                  for (const size of draft.sizes) for (const color of namedColors) next[cellKey(size, color.uid)] = value
                  set('qty', next)
                }}
              />
            )}
          </Card>
        </div>

        {/* Side column */}
        <div className="flex flex-col gap-5 lg:sticky lg:top-36">
          <Card title="الحالة">
            <div className="flex flex-col gap-4">
              <ToggleRow title="معروض في المتجر" body="عند الإيقاف يختفي المنتج من المتجر ويبقى هنا." checked={draft.active} onChange={(value) => set('active', value)} />
              <ToggleRow title="منتج مميز" body="يظهر في قسم المميز والعروض بالصفحة الرئيسية." checked={draft.featured} onChange={(value) => set('featured', value)} icon={<Star size={14} className="text-amber-500" fill="currentColor" />} />
            </div>
          </Card>

          <Card title="السعر والتصنيف">
            <div className="flex flex-col gap-4">
              <Labeled label="السعر" required>
                <div className="relative">
                  <input className="field !pl-16 text-right text-[15px] font-semibold tabular" type="number" min="0" step="0.01" inputMode="decimal" value={draft.price} onChange={(event) => set('price', event.target.value)} placeholder="0" dir="ltr" />
                  <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-muted">جنيه</span>
                </div>
              </Labeled>
              <Labeled label="القسم">
                <div className="grid grid-cols-2 gap-1 rounded-lg border border-line-strong bg-white p-1">
                  {categories.map((item) => (
                    <button key={item} type="button" onClick={() => set('category', item)} className={`rounded-md py-1.5 text-[13px] font-medium transition ${draft.category === item ? 'bg-accent-soft text-accent' : 'text-muted hover:text-ink'}`}>
                      {categoryLabel(item)}
                    </button>
                  ))}
                </div>
              </Labeled>
              <Labeled label="رابط المنتج" hint="اختياري. حروف إنجليزية صغيرة وشرطات.">
                <div className="flex overflow-hidden rounded-[10px] border border-line-strong focus-within:border-accent focus-within:ring-[3px] focus-within:ring-indigo-500/15" dir="ltr">
                  <span className="grid place-items-center bg-slate-50 px-2.5 text-xs text-muted">/products/</span>
                  <input className="min-h-10 w-full bg-white px-2.5 text-[13px] outline-none" value={draft.slug} onChange={(event) => set('slug', event.target.value)} placeholder="linen-wrap-dress" />
                  {!draft.slug && draft.name ? (
                    <button type="button" className="bg-white px-2.5 text-xs font-medium text-accent" onClick={() => set('slug', slugify(draft.name))}>توليد</button>
                  ) : null}
                </div>
              </Labeled>
            </div>
          </Card>

          <Card title="معاينة في المتجر">
            <div className="overflow-hidden rounded-xl border border-line">
              <div className="relative aspect-[4/5] bg-slate-100">
                {draft.image ? <img src={draft.image} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-[13px] text-subtle">لا توجد صورة</div>}
                {draft.featured ? <span className="absolute start-2 top-2 rounded-md bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-amber-600">مميز</span> : null}
                {optionCount > 0 && inStockCount === 0 ? <span className="absolute bottom-2 start-2 rounded-md bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white">نفد المخزون</span> : null}
              </div>
              <div className="p-3">
                <p className="text-[11px] text-muted">{categoryLabel(draft.category)}</p>
                <p className="truncate font-semibold">{draft.nameAr || draft.name || 'اسم المنتج'}</p>
                <p className="mt-1 font-bold tabular">{draft.price ? money(draft.price) : '—'}</p>
                {namedColors.length > 0 ? (
                  <div className="mt-2 flex gap-1">
                    {namedColors.map((color) => <span key={color.uid} className="h-3.5 w-3.5 rounded-full ring-1 ring-black/10" style={{ background: color.hex }} title={color.name} />)}
                  </div>
                ) : null}
              </div>
            </div>
            {meta ? (
              <dl className="mt-4 space-y-1.5 text-xs text-muted">
                <div className="flex justify-between gap-2"><dt>تاريخ الإضافة</dt><dd>{formatDate(meta.created)}</dd></div>
                <div className="flex justify-between gap-2"><dt>آخر تعديل</dt><dd>{formatDate(meta.updated)}</dd></div>
              </dl>
            ) : null}
          </Card>
        </div>
      </div>

      {toast ? (
        <div className="fixed inset-x-0 bottom-6 z-50 mx-auto flex w-fit items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-[13px] font-medium text-white shadow-[var(--shadow-pop)]" role="status">
          <Check size={16} className="text-emerald-400" /> {toast}
        </div>
      ) : null}
    </form>
  )
}

function Card({ title, subtitle, action, children }: { title: string; subtitle?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="panel">
      <header className="flex items-start justify-between gap-3 px-5 pt-4 pb-3">
        <div>
          <h2 className="text-[15px] font-semibold">{title}</h2>
          {subtitle ? <p className="mt-0.5 text-xs leading-5 text-muted">{subtitle}</p> : null}
        </div>
        {action}
      </header>
      <div className="px-5 pb-5">{children}</div>
    </section>
  )
}

function Labeled({ label, hint, required, children }: { label: string; hint?: string; required?: boolean; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-medium text-ink-2">
        {label}
        {required ? <span className="text-clay"> *</span> : null}
      </span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-subtle">{hint}</span> : null}
    </label>
  )
}

function ToggleRow({ title, body, checked, onChange, icon }: { title: string; body: string; checked: boolean; onChange: (value: boolean) => void; icon?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <p className="flex items-center gap-1.5 text-[13.5px] font-medium">{icon}{title}</p>
        <p className="mt-0.5 text-xs leading-5 text-muted">{body}</p>
      </div>
      <Switch checked={checked} onChange={onChange} label={title} />
    </div>
  )
}

function useUpload(onChange: (url: string) => void, onBusy: (busy: boolean) => void) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const upload = useCallback(
    async (file: File | undefined) => {
      if (!file) return
      setError(null)
      setBusy(true)
      onBusy(true)
      try {
        onChange(await uploadProductImage(file))
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'تعذّر رفع الصورة.')
      } finally {
        setBusy(false)
        onBusy(false)
      }
    },
    [onChange, onBusy],
  )
  return { busy, error, upload }
}

function MainImage({ value, onChange, onBusy }: { value: string; onChange: (url: string) => void; onBusy: (busy: boolean) => void }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const [showUrl, setShowUrl] = useState(false)
  const { busy, error, upload } = useUpload(onChange, onBusy)

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-4 sm:flex-row">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          onDragOver={(event) => {
            event.preventDefault()
            setOver(true)
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(event) => {
            event.preventDefault()
            setOver(false)
            void upload(event.dataTransfer.files[0])
          }}
          disabled={busy}
          className={`relative grid aspect-[4/5] w-40 mx-auto sm:mx-0 shrink-0 place-items-center overflow-hidden rounded-xl border-2 border-dashed transition sm:w-48 ${
            over ? 'border-accent bg-accent-soft' : value ? 'border-transparent' : 'border-line-strong bg-slate-50 hover:border-accent/50 hover:bg-accent-soft/40'
          }`}
        >
          {value ? <img src={value} alt="" className="absolute inset-0 h-full w-full object-cover" /> : null}
          {!value ? (
            <span className="flex flex-col items-center gap-2 px-4 text-center">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-white text-accent shadow-sm"><UploadCloud size={19} /></span>
              <span className="text-[13px] font-medium">اسحب الصورة هنا</span>
              <span className="text-xs text-muted">أو اضغط للاختيار</span>
            </span>
          ) : null}
          {busy ? <span className="absolute inset-0 grid place-items-center bg-white/80 text-[13px] font-medium"><Loader2 size={20} className="animate-spin text-accent" /></span> : null}
        </button>
        <div className="flex flex-1 flex-col justify-center gap-2">
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-ghost" onClick={() => fileRef.current?.click()} disabled={busy}>
              <ImagePlus size={15} /> {value ? 'تغيير الصورة' : 'رفع صورة'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setShowUrl((current) => !current)}>من رابط</button>
            {value ? (
              <button type="button" className="btn btn-ghost !text-clay" onClick={() => onChange('')} disabled={busy}>
                <X size={15} /> إزالة
              </button>
            ) : null}
          </div>
          {showUrl ? <input className="field text-[13px]" dir="ltr" placeholder="https://…" value={value} onChange={(event) => onChange(event.target.value)} /> : null}
          <p className="text-xs text-muted">أفضل نسبة 4:5 (مثل 1200×1500). الصور تُحفظ في مساحة Supabase الخاصة بالمتجر.</p>
          {error ? <p className="text-xs text-clay">{error}</p> : null}
        </div>
      </div>
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" className="hidden" onChange={(event) => {
        void upload(event.target.files?.[0])
        event.target.value = ''
      }} />
    </div>
  )
}

function ColorImage({ value, onChange, onBusy }: { value: string; onChange: (url: string) => void; onBusy: (busy: boolean) => void }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const { busy, error, upload } = useUpload(onChange, onBusy)
  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault()
          void upload(event.dataTransfer.files[0])
        }}
        className="group relative grid h-14 w-11 place-items-center overflow-hidden rounded-lg border border-dashed border-line-strong bg-slate-50 text-subtle hover:border-accent hover:text-accent"
        title={error ?? (value ? 'تغيير صورة اللون' : 'رفع صورة اللون')}
        aria-label={value ? 'تغيير صورة اللون' : 'رفع صورة اللون'}
        disabled={busy}
      >
        {value ? <img src={value} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <ImagePlus size={16} />}
        {busy ? <span className="absolute inset-0 grid place-items-center bg-white/80"><Loader2 size={15} className="animate-spin text-accent" /></span> : null}
      </button>
      {value && !busy ? (
        <button type="button" onClick={() => onChange('')} className="absolute -end-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-white text-muted shadow ring-1 ring-line hover:text-clay" aria-label="إزالة صورة اللون">
          <X size={11} />
        </button>
      ) : null}
      {error ? <span className="absolute -bottom-1 end-0 h-2 w-2 rounded-full bg-clay" title={error} /> : null}
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" className="hidden" onChange={(event) => {
        void upload(event.target.files?.[0])
        event.target.value = ''
      }} />
    </div>
  )
}

function SizeChips({ sizes, onChange }: { sizes: string[]; onChange: (sizes: string[]) => void }) {
  const [text, setText] = useState('')

  function add(raw: string) {
    const parts = raw.split(/[,،]/).map((part) => part.trim()).filter(Boolean)
    const next = [...sizes]
    for (const part of parts) if (!next.some((size) => size.toLowerCase() === part.toLowerCase())) next.push(part)
    onChange(next)
    setText('')
  }

  function onKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' || event.key === ',' || event.key === '،') {
      event.preventDefault()
      if (text.trim()) add(text)
    } else if (event.key === 'Backspace' && !text && sizes.length > 0) {
      onChange(sizes.slice(0, -1))
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-[10px] border border-line-strong bg-white p-1.5 focus-within:border-accent focus-within:ring-[3px] focus-within:ring-indigo-500/15">
        {sizes.map((size) => (
          <span key={size} className="inline-flex items-center gap-1 rounded-md bg-slate-100 py-1 ps-2.5 pe-1 text-[13px] font-medium" dir="ltr">
            {size}
            <button type="button" onClick={() => onChange(sizes.filter((item) => item !== size))} className="grid h-5 w-5 place-items-center rounded text-muted hover:bg-slate-200 hover:text-clay" aria-label={`حذف المقاس ${size}`}>
              <X size={12} />
            </button>
          </span>
        ))}
        <input
          className="min-w-28 flex-1 bg-transparent px-1.5 py-1 text-[13px] outline-none"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => text.trim() && add(text)}
          placeholder={sizes.length ? 'أضف مقاسًا…' : 'مثال: S ثم Enter'}
          aria-label="إضافة مقاس"
        />
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-muted">مجموعات جاهزة:</span>
        {SIZE_PRESETS.map((preset) => (
          <button key={preset.label} type="button" onClick={() => add(preset.sizes.join(','))} className="rounded-md border border-line px-2 py-0.5 text-xs text-ink-2 hover:border-accent hover:text-accent">
            {preset.label}
          </button>
        ))}
      </div>
    </div>
  )
}

function StockMatrix({
  sizes,
  colors,
  qty,
  onChange,
  onFill,
}: {
  sizes: string[]
  colors: ColorDraft[]
  qty: Record<string, string>
  onChange: (key: string, value: string) => void
  onFill: (value: string) => void
}) {
  const [fill, setFill] = useState('')
  const totals = useMemo(
    () => colors.map((color) => sizes.reduce((sum, size) => sum + (Number(qty[cellKey(size, color.uid)]) || 0), 0)),
    [colors, sizes, qty],
  )

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="bg-slate-50">
              <th className="sticky start-0 z-[1] bg-slate-50 px-3 py-2.5 text-start text-xs font-semibold text-muted">اللون \ المقاس</th>
              {sizes.map((size) => <th key={size} className="px-2 py-2.5 text-center text-xs font-semibold text-ink-2" dir="ltr">{size}</th>)}
              <th className="px-3 py-2.5 text-center text-xs font-semibold text-muted">المجموع</th>
            </tr>
          </thead>
          <tbody>
            {colors.map((color, index) => (
              <tr key={color.uid} className="border-t border-slate-100">
                <th className="sticky start-0 z-[1] bg-white px-3 py-2 text-start font-medium">
                  <span className="flex items-center gap-2 whitespace-nowrap">
                    <span className="h-3 w-3 rounded-full ring-1 ring-black/10" style={{ background: color.hex }} />
                    {color.name}
                  </span>
                </th>
                {sizes.map((size) => {
                  const key = cellKey(size, color.uid)
                  const value = qty[key] ?? '0'
                  const zero = !Number(value)
                  return (
                    <td key={size} className="px-1.5 py-1.5 text-center">
                      <input
                        type="number"
                        min="0"
                        step="1"
                        inputMode="numeric"
                        value={value}
                        onFocus={(event) => event.target.select()}
                        onChange={(event) => onChange(key, event.target.value.replace(/[^0-9]/g, ''))}
                        className={`h-9 w-16 rounded-lg border text-center tabular outline-none transition focus:border-accent focus:ring-[3px] focus:ring-indigo-500/15 ${
                          zero ? 'border-red-200 bg-red-50/60 text-clay' : 'border-line-strong bg-white'
                        }`}
                        aria-label={`كمية ${color.name} مقاس ${size}`}
                        dir="ltr"
                      />
                    </td>
                  )
                })}
                <td className="px-3 py-2 text-center font-semibold tabular">{totals[index]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <span>تعبئة كل الخانات بـ</span>
        <input className="h-8 w-16 rounded-lg border border-line-strong text-center tabular outline-none focus:border-accent" value={fill} onChange={(event) => setFill(event.target.value.replace(/[^0-9]/g, ''))} placeholder="10" dir="ltr" aria-label="الكمية لكل الخانات" />
        <button type="button" className="btn btn-ghost !min-h-8 text-xs" disabled={!fill} onClick={() => onFill(fill)}>تطبيق</button>
        <span className="ms-auto inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-red-200 bg-red-50" /> الخانات الحمراء نفدت</span>
      </div>
    </div>
  )
}
