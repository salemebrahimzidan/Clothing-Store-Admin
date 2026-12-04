import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Search } from 'lucide-react'
import { Empty, ErrorNote, Field, Page, Spinner } from '../components/ui'
import { asColors, categoryLabel, relatedProduct, searchTerm, translateError, type Product, type StockRow } from '../lib/format'
import { useDebouncedParam, writeParams } from '../lib/search'
import { supabase } from '../lib/supabase'

type ListedProduct = Pick<Product, 'id' | 'name' | 'category' | 'sizes' | 'colors'>

export default function Inventory() {
  const [rows, setRows] = useState<StockRow[]>([])
  const [products, setProducts] = useState<ListedProduct[]>([])
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useDebouncedParam(params, setParams)
  const onlyLow = params.get('low') === '1'
  const sort = params.get('sort') === 'quantity-desc' || params.get('sort') === 'name' ? params.get('sort')! : 'quantity'
  const filtered = params.size > 0
  const [tick, setTick] = useState(0)
  const [productId, setProductId] = useState('')
  const [size, setSize] = useState('')
  const [colorName, setColorName] = useState('')
  const [quantity, setQuantity] = useState('0')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    let ignore = false
    void Promise.all([
      client.from('product_stock').select('*, products(id, name, category)').order('quantity'),
      client.from('products').select('id, name, category, sizes, colors').order('name'),
    ]).then(([stock, catalog]) => {
      if (ignore) return
      if (stock.error || catalog.error) {
        setError(translateError(stock.error ?? catalog.error))
        setLoading(false)
        return
      }
      const nextRows = (stock.data ?? []) as StockRow[]
      setRows(nextRows)
      setDrafts(Object.fromEntries(nextRows.map((row) => [row.id, String(row.quantity)])))
      const nextProducts = (catalog.data ?? []).map((product) => ({
        ...product,
        sizes: product.sizes ?? [],
        colors: asColors(product.colors),
      }))
      setProducts(nextProducts)
      setProductId((current) => current || nextProducts[0]?.id || '')
      setLoading(false)
    })
    return () => {
      ignore = true
    }
  }, [tick])

  const selected = products.find((product) => product.id === productId)
  const term = searchTerm(query).toLowerCase()
  const visible = rows
    .filter((row) => {
      const name = relatedProduct(row.products)?.name ?? ''
      const matches = !term || name.toLowerCase().includes(term) || row.size.toLowerCase().includes(term) || row.color_name.toLowerCase().includes(term)
      return matches && (!onlyLow || row.quantity <= 5)
    })
    .sort((a, b) => {
      if (sort === 'name') return (relatedProduct(a.products)?.name ?? '').localeCompare(relatedProduct(b.products)?.name ?? '', 'ar')
      if (sort === 'quantity-desc') return b.quantity - a.quantity
      return a.quantity - b.quantity
    })

  async function saveQuantity(row: StockRow) {
    if (!supabase) return
    const next = Number(drafts[row.id])
    if (!Number.isInteger(next) || next < 0) {
      setError('الكمية يجب أن تكون رقمًا صحيحًا غير سالب.')
      return
    }
    setError(null)
    const { error: saveError } = await supabase.from('product_stock').update({ quantity: next }).eq('id', row.id)
    if (saveError) {
      setError(translateError(saveError))
      return
    }
    setTick((value) => value + 1)
  }

  async function addStock(event: FormEvent) {
    event.preventDefault()
    if (!supabase || !selected) return
    const color = selected.colors.find((item) => item.name === colorName)
    const nextQuantity = Number(quantity)
    if (!size || !colorName || !Number.isInteger(nextQuantity) || nextQuantity < 0) {
      setError('اختر مقاسًا ولونًا وكمية صحيحة.')
      return
    }
    setSaving(true)
    setError(null)
    const { error: saveError } = await supabase.from('product_stock').insert({
      product_id: selected.id,
      size,
      color_name: colorName,
      color_hex: color?.hex || null,
      image: color?.image || null,
      quantity: nextQuantity,
    })
    setSaving(false)
    if (saveError) {
      setError(translateError(saveError))
      return
    }
    setQuantity('0')
    setTick((value) => value + 1)
  }

  return (
    <Page title="المخزون" description="الكمية الدقيقة ظاهرة للمدير فقط. المتجر لاحقًا يرى التوفر من دون الرقم.">
      <form onSubmit={addStock} className="panel grid gap-3 p-4 md:grid-cols-5">
        <Field label="المنتج">
          <select className="field" value={productId} onChange={(event) => { setProductId(event.target.value); setSize(''); setColorName('') }}>
            {products.length === 0 ? <option value="">لا توجد منتجات</option> : null}
            {products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
          </select>
        </Field>
        <Field label="المقاس">
          <select className="field" value={size} onChange={(event) => setSize(event.target.value)}>
            <option value="">اختر</option>
            {(selected?.sizes ?? []).map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </Field>
        <Field label="اللون">
          <select className="field" value={colorName} onChange={(event) => setColorName(event.target.value)}>
            <option value="">اختر</option>
            {(selected?.colors ?? []).map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}
          </select>
        </Field>
        <Field label="الكمية">
          <input className="field" type="number" min="0" step="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
        </Field>
        <div className="flex items-end">
          <button className="btn btn-primary w-full" disabled={saving || !selected}>{saving ? 'جارٍ الإضافة…' : 'إضافة كمية'}</button>
        </div>
      </form>
      {selected && (selected.sizes.length === 0 || selected.colors.length === 0) ? (
        <ErrorNote>
          أضف المقاسات والألوان في صفحة المنتج قبل تسجيل مخزون له.{' '}
          <Link to={`/products/${selected.id}`} className="font-semibold underline">فتح المنتج</Link>
        </ErrorNote>
      ) : null}
      <div className="panel grid gap-3 p-3 md:grid-cols-[1.4fr_0.8fr_auto]">
        <label className="relative">
          <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted" />
          <input className="field ps-9" placeholder="ابحث بالمنتج أو المقاس أو اللون" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <select className="field" value={sort} onChange={(event) => setParams((current) => writeParams(current, { sort: event.target.value }, { sort: 'quantity' }), { replace: true })}>
          <option value="quantity">الكمية: الأقل</option>
          <option value="quantity-desc">الكمية: الأعلى</option>
          <option value="name">اسم المنتج</option>
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={onlyLow}
            onChange={(event) => setParams((current) => writeParams(current, { low: event.target.checked ? '1' : null }), { replace: true })}
          />
          5 أو أقل فقط
        </label>
      </div>
      <div className="flex items-center justify-between text-sm text-muted">
        <p>{loading ? 'جارٍ التحميل…' : `${visible.length} صف`}</p>
        {filtered ? (
          <button type="button" className="text-olive" onClick={() => setParams({}, { replace: true })}>مسح التصفية</button>
        ) : null}
      </div>
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      <div className="panel overflow-x-auto">
        {loading ? <Spinner /> : visible.length === 0 ? <Empty>لا توجد كميات مطابقة.</Empty> : (
          <table className="grid-table min-w-[760px]">
            <thead>
              <tr>
                <th>المنتج</th>
                <th>المقاس</th>
                <th>اللون</th>
                <th>الكمية</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => {
                const product = relatedProduct(row.products)
                return (
                  <tr key={row.id}>
                    <td>
                      {product ? (
                        <Link className="font-medium hover:underline" to={`/products/${row.product_id}`}>{product.name}</Link>
                      ) : (
                        <p className="font-medium">منتج محذوف</p>
                      )}
                      {product ? <p className="text-xs text-muted">{categoryLabel(product.category)}</p> : null}
                    </td>
                    <td>{row.size}</td>
                    <td>
                      <span className="inline-flex items-center gap-2">
                        {row.color_hex ? <span className="h-3 w-3 rounded-full border border-line" style={{ background: row.color_hex }} /> : null}
                        {row.color_name}
                      </span>
                    </td>
                    <td>
                      <input
                        className="field w-24"
                        type="number"
                        min="0"
                        step="1"
                        value={drafts[row.id] ?? String(row.quantity)}
                        onChange={(event) => setDrafts((current) => ({ ...current, [row.id]: event.target.value }))}
                      />
                    </td>
                    <td>
                      <button type="button" className="btn btn-ghost" onClick={() => void saveQuantity(row)}>حفظ</button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </Page>
  )
}
