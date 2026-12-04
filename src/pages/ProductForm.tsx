import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import ImageUpload from '../components/ImageUpload'
import { ErrorNote, Field, Page, Pill, Spinner } from '../components/ui'
import { asColors, categories, categoryLabel, money, translateError, type Category, type ProductColor } from '../lib/format'
import { supabase } from '../lib/supabase'

type ColorDraft = { name: string; hex: string; image: string }

const emptyColor = (): ColorDraft => ({ name: '', hex: '#1b1916', image: '' })

export default function ProductForm() {
  const { id } = useParams()
  const navigate = useNavigate()
  const isNew = !id
  const [loading, setLoading] = useState(!isNew)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [nameAr, setNameAr] = useState('')
  const [slug, setSlug] = useState('')
  const [descriptionAr, setDescriptionAr] = useState('')
  const [price, setPrice] = useState('')
  const [category, setCategory] = useState<Category>('Women')
  const [description, setDescription] = useState('')
  const [image, setImage] = useState('')
  const [sizesText, setSizesText] = useState('')
  const [colors, setColors] = useState<ColorDraft[]>([emptyColor()])
  const [featured, setFeatured] = useState(false)
  const [active, setActive] = useState(true)
  const [found, setFound] = useState(isNew)
  const [uploading, setUploading] = useState(0)
  const trackUpload = (busy: boolean) => setUploading((count) => Math.max(0, count + (busy ? 1 : -1)))

  useEffect(() => {
    if (!id || !supabase) return
    const client = supabase
    let ignore = false
    void client.from('products').select('*').eq('id', id).maybeSingle().then(({ data, error: loadError }) => {
      if (ignore) return
      if (loadError || !data) {
        setError(loadError ? translateError(loadError) : 'المنتج غير موجود.')
        setFound(false)
        setLoading(false)
        return
      }
      setName(data.name)
      setNameAr(data.name_ar ?? '')
      setSlug(data.slug ?? '')
      setDescriptionAr(data.description_ar ?? '')
      setPrice(String(data.price))
      setCategory(data.category)
      setDescription(data.description ?? '')
      setImage(data.image)
      setSizesText((data.sizes ?? []).join(', '))
      const loaded = asColors(data.colors).map((color) => ({
        name: color.name,
        hex: color.hex || '#1b1916',
        image: color.image || '',
      }))
      setColors(loaded.length ? loaded : [emptyColor()])
      setFeatured(Boolean(data.featured))
      setActive(Boolean(data.active))
      setFound(true)
      setLoading(false)
    })
    return () => {
      ignore = true
    }
  }, [id])

  function updateColor(index: number, patch: Partial<ColorDraft>) {
    setColors((current) => current.map((color, colorIndex) => colorIndex === index ? { ...color, ...patch } : color))
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    const sizes = sizesText.split(/[,،]/).map((size) => size.trim()).filter(Boolean)
    if (new Set(sizes).size !== sizes.length) {
      setError('المقاسات مكررة.')
      return
    }
    const nextColors: ProductColor[] = colors
      .map((color) => ({
        name: color.name.trim(),
        ...(color.hex.trim() ? { hex: color.hex.trim() } : {}),
        ...(color.image.trim() ? { image: color.image.trim() } : {}),
      }))
      .filter((color) => color.name)
    const colorNames = nextColors.map((color) => color.name.toLowerCase())
    if (new Set(colorNames).size !== colorNames.length) {
      setError('أسماء الألوان مكررة.')
      return
    }
    if (nextColors.some((color) => color.hex && !/^#[0-9a-fA-F]{6}$/.test(color.hex))) {
      setError('درجة اللون غير صحيحة.')
      return
    }
    const cleanSlug = slug.trim().toLowerCase()
    if (cleanSlug && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(cleanSlug)) {
      setError('رابط المنتج يقبل حروفًا إنجليزية صغيرة وأرقامًا وشرطات فقط، مثل linen-dress.')
      return
    }
    const payload = {
      name: name.trim(),
      name_ar: nameAr.trim() || null,
      slug: cleanSlug || null,
      description_ar: descriptionAr.trim() || null,
      price: Number(price),
      category,
      description: description.trim(),
      image: image.trim(),
      sizes,
      colors: nextColors,
      featured,
      active,
    }
    if (!payload.name || !payload.image || Number.isNaN(payload.price) || payload.price < 0) {
      setError('الاسم والصورة والسعر الصحيح مطلوبة.')
      return
    }
    if (uploading > 0) {
      setError('انتظر حتى ينتهي رفع الصور.')
      return
    }

    // Every size × color gets a stock row so it shows up in Inventory.
    const wanted = sizes.flatMap((size) => nextColors.map((color) => ({ size, color })))
    const key = (size: string, colorName: string) => `${size}\u0000${colorName}`
    const wantedKeys = new Set(wanted.map((option) => key(option.size, option.color.name)))

    setSaving(true)
    setError(null)
    try {
      let productId = id
      if (isNew) {
        const { data, error: insertError } = await supabase.from('products').insert(payload).select('id').single()
        if (insertError) throw insertError
        productId = data.id
      } else {
        // Stock rows for removed sizes or colors must go before the product loses those options.
        const { data: existing, error: stockError } = await supabase
          .from('product_stock')
          .select('id, size, color_name, quantity')
          .eq('product_id', id)
        if (stockError) throw stockError
        const obsolete = (existing ?? []).filter((row) => !wantedKeys.has(key(row.size, row.color_name)))
        const withQuantity = obsolete.filter((row) => row.quantity > 0)
        if (withQuantity.length > 0) {
          const lines = withQuantity.map((row) => `${row.size} / ${row.color_name}: ${row.quantity}`).join('\n')
          if (!window.confirm(`ستُحذف كميات المقاسات أو الألوان التي أزلتها:\n${lines}\n\nمتابعة؟`)) {
            setSaving(false)
            return
          }
        }
        if (obsolete.length > 0) {
          const { error: deleteError } = await supabase.from('product_stock').delete().in('id', obsolete.map((row) => row.id))
          if (deleteError) throw deleteError
        }
        const { error: updateError } = await supabase.from('products').update(payload).eq('id', id)
        if (updateError) throw updateError
        // Keep each color's swatch and photo in step on its stock rows.
        for (const color of nextColors) {
          const { error: syncError } = await supabase
            .from('product_stock')
            .update({ color_hex: color.hex ?? null, image: color.image ?? null })
            .eq('product_id', id)
            .eq('color_name', color.name)
          if (syncError) throw syncError
        }
      }
      if (wanted.length > 0) {
        const { error: stockInsertError } = await supabase.from('product_stock').upsert(
          wanted.map((option) => ({
            product_id: productId,
            size: option.size,
            color_name: option.color.name,
            color_hex: option.color.hex ?? null,
            image: option.color.image ?? null,
            quantity: 0,
          })),
          { onConflict: 'product_id,size,color_name', ignoreDuplicates: true },
        )
        if (stockInsertError) throw stockInsertError
      }
      navigate(isNew ? '/inventory' : '/products')
    } catch (saveError) {
      setError(translateError(saveError as { message?: string; code?: string }))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Page
      title={isNew ? 'منتج جديد' : 'تعديل المنتج'}
      description="ارفع الصور وحدّد المقاسات والألوان. كل مقاس ولون يظهر تلقائيًا في صفحة المخزون لتحديد كميته."
      crumbs={[{ label: 'المنتجات', to: '/products' }, { label: isNew ? 'جديد' : name || 'تعديل' }]}
      action={<Link to="/products" className="btn btn-ghost"><ArrowRight size={16} /> المنتجات</Link>}
    >
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      {loading ? <Spinner /> : found ? (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <form onSubmit={onSubmit} className="panel grid gap-4 p-5 md:grid-cols-2">
          <Field label="الاسم بالإنجليزية">
            <input className="field" dir="ltr" value={name} onChange={(event) => setName(event.target.value)} required />
          </Field>
          <Field label="الاسم بالعربية">
            <input className="field" value={nameAr} onChange={(event) => setNameAr(event.target.value)} />
          </Field>
          <Field label="رابط المنتج في المتجر (اختياري)">
            <input className="field" dir="ltr" value={slug} onChange={(event) => setSlug(event.target.value)} placeholder="linen-wrap-dress" />
          </Field>
          <Field label="السعر بالجنيه">
            <input className="field" type="number" min="0" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} required />
          </Field>
          <Field label="القسم">
            <select className="field" value={category} onChange={(event) => setCategory(event.target.value as Category)}>
              {categories.map((item) => <option key={item} value={item}>{categoryLabel(item)}</option>)}
            </select>
          </Field>
          <div className="md:col-span-2">
            <ImageUpload label="الصورة الرئيسية" value={image} onChange={setImage} onBusyChange={trackUpload} required />
          </div>
          <div className="md:col-span-2">
            <Field label="الوصف بالإنجليزية">
              <textarea className="field min-h-28" dir="ltr" value={description} onChange={(event) => setDescription(event.target.value)} />
            </Field>
          </div>
          <div className="md:col-span-2">
            <Field label="الوصف بالعربية">
              <textarea className="field min-h-28" value={descriptionAr} onChange={(event) => setDescriptionAr(event.target.value)} />
            </Field>
          </div>
          <div className="md:col-span-2">
            <Field label="المقاسات، مفصولة بفاصلة">
              <input className="field" value={sizesText} onChange={(event) => setSizesText(event.target.value)} placeholder="S, M, L" />
            </Field>
          </div>
          <div className="md:col-span-2 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">الألوان</p>
              <button type="button" className="btn btn-ghost" onClick={() => setColors((current) => [...current, emptyColor()])}>
                إضافة لون
              </button>
            </div>
            {colors.map((color, index) => (
              <div key={index} className="grid gap-3 rounded-2xl border border-line p-3 md:grid-cols-[1fr_auto_auto] md:items-start">
                <input className="field" placeholder="اسم اللون" value={color.name} onChange={(event) => updateColor(index, { name: event.target.value })} />
                <input className="field h-11 w-full md:w-16" type="color" value={color.hex} onChange={(event) => updateColor(index, { hex: event.target.value })} aria-label="درجة اللون" />
                <button type="button" className="btn btn-ghost" onClick={() => setColors((current) => current.length === 1 ? [emptyColor()] : current.filter((_, colorIndex) => colorIndex !== index))}>
                  حذف اللون
                </button>
                <div className="md:col-span-3">
                  <ImageUpload compact label="صورة هذا اللون (اختياري)" value={color.image} onChange={(url) => updateColor(index, { image: url })} onBusyChange={trackUpload} />
                </div>
              </div>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={featured} onChange={(event) => setFeatured(event.target.checked)} />
            منتج مميز
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} />
            معروض في المتجر
          </label>
          <div className="md:col-span-2">
            <button className="btn btn-primary" type="submit" disabled={saving || uploading > 0}>{saving ? 'جارٍ الحفظ…' : uploading > 0 ? 'جارٍ رفع الصور…' : 'حفظ المنتج'}</button>
          </div>
        </form>
        <aside className="panel h-fit space-y-3 p-5 lg:sticky lg:top-6">
          <p className="text-sm text-muted">معاينة</p>
          {image.trim() ? (
            <img src={image.trim()} alt="" className="h-56 w-full rounded-2xl object-cover" />
          ) : (
            <div className="grid h-56 place-items-center rounded-2xl bg-paper text-sm text-muted">لا توجد صورة</div>
          )}
          <div>
            <h2 className="text-lg font-semibold">{nameAr.trim() || name.trim() || 'اسم المنتج'}</h2>
            {name.trim() && nameAr.trim() ? <p className="mt-1 text-xs text-muted" dir="ltr">{name.trim()}</p> : null}
            <p className="mt-1 text-sm text-muted">{categoryLabel(category)} · {price.trim() ? money(price) : '—'}</p>
            {slug.trim() ? <p className="mt-1 text-xs text-muted" dir="ltr">/{slug.trim()}</p> : null}
          </div>
          {sizesText.trim() ? <p className="text-xs text-muted">{sizesText}</p> : null}
          <div className="flex flex-wrap gap-2">
            {colors.filter((color) => color.name.trim()).map((color) => (
              <span key={`${color.name}-${color.hex}`} className="inline-flex items-center gap-2 rounded-full border border-line px-2.5 py-1 text-xs">
                <span className="h-3 w-3 rounded-full border border-line" style={{ background: color.hex || '#1b1916' }} />
                {color.name}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Pill tone={active ? 'ok' : 'muted'}>{active ? 'معروض' : 'مخفي'}</Pill>
            {featured ? <Pill tone="gold">مميز</Pill> : null}
          </div>
        </aside>
        </div>
      ) : null}
    </Page>
  )
}
