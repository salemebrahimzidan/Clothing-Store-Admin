import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Search, ArrowUpDown, Plus, X } from 'lucide-react'
import { Empty, ErrorNote, Field, Page, Pagination, TableSkeleton, Dropdown } from '../components/ui'
import { asColors, categoryLabel, relatedProduct, searchTerm, translateError, type Product, type StockRow } from '../lib/format'
import { useDebouncedParam, writeParams } from '../lib/search'
import { supabase } from '../lib/supabase'
import { clampPage, useFitPageSize } from '../lib/useFitPageSize'

type ListedProduct = Pick<Product, 'id' | 'name' | 'category' | 'sizes' | 'colors'>

// Quantities are whole pieces: keep digits only (Arabic digits become 0-9),
// so "12.5", "-3" or "1e2" can't be typed at all.
const wholeNumber = (value: string) =>
  value.replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit))).replace(/\D/g, '')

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
  const filtered = [...params.keys()].some((key) => key !== 'page')
  const [tick, setTick] = useState(0)
  const [productId, setProductId] = useState('')
  const [size, setSize] = useState('')
  const [colorName, setColorName] = useState('')
  const [quantity, setQuantity] = useState('0')
  const [saving, setSaving] = useState(false)
  // The add-stock form opens on demand so the list can use the whole screen.
  const [addOpen, setAddOpen] = useState(false)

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

  // A page fills the screen; the rest go to the next page.
  const listRef = useRef<HTMLDivElement>(null)
  const pageSize = useFitPageSize(listRef, { enabled: !loading && visible.length > 0 })
  const pageCount = Math.max(1, Math.ceil(visible.length / pageSize))
  const page = clampPage(params.get('page'), pageCount)
  const pageRows = visible.slice((page - 1) * pageSize, page * pageSize)

  function goToPage(next: number) {
    setParams((current) => writeParams(current, { page: String(next) }, { page: '1' }), { replace: true })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function saveQuantity(row: StockRow) {
    if (!supabase) return
    const draft = drafts[row.id] ?? ''
    const next = Number(draft)
    if (draft === '' || !Number.isInteger(next) || next < 0) {
      setError('اكتب الكمية رقمًا صحيحًا، مثل 0 أو 12.')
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
    if (!size || !colorName || quantity === '' || !Number.isInteger(nextQuantity) || nextQuantity < 0) {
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
    <Page
      title="المخزون"
      description="الكمية الدقيقة ظاهرة للمدير فقط. المتجر لاحقًا يرى التوفر من دون الرقم."
      action={
        <button type="button" className={addOpen ? 'btn btn-ghost' : 'btn btn-primary'} onClick={() => setAddOpen((value) => !value)} aria-expanded={addOpen}>
          {addOpen ? <X size={16} /> : <Plus size={16} />} {addOpen ? 'إغلاق' : 'إضافة كمية'}
        </button>
      }
    >
      {addOpen ? (
      <form onSubmit={addStock} className="panel grid gap-3 p-4 md:grid-cols-5" style={{ animation: 'fade-in 0.15s both' }}>
        <Field label="المنتج">
          <Dropdown
            variant="field"
            label="المنتج"
            placeholder="اختر المنتج"
            emptyText="لا توجد منتجات بعد"
            value={productId}
            onChange={(next) => { setProductId(next); setSize(''); setColorName('') }}
            options={products.map((product) => ({ value: product.id, label: product.name, hint: categoryLabel(product.category) }))}
          />
        </Field>
        <Field label="المقاس">
          <Dropdown
            variant="field"
            label="المقاس"
            placeholder="اختر المقاس"
            emptyText="لا توجد مقاسات لهذا المنتج"
            disabled={!selected}
            value={size}
            onChange={setSize}
            options={(selected?.sizes ?? []).map((item) => ({ value: item, label: item }))}
          />
        </Field>
        <Field label="اللون">
          <Dropdown
            variant="field"
            label="اللون"
            placeholder="اختر اللون"
            emptyText="لا توجد ألوان لهذا المنتج"
            disabled={!selected}
            value={colorName}
            onChange={setColorName}
            options={(selected?.colors ?? []).map((item) => ({ value: item.name, label: item.name, swatch: item.hex || undefined }))}
          />
        </Field>
        <Field label="الكمية">
          <input className="field" type="text" inputMode="numeric" dir="ltr" maxLength={6} value={quantity} onChange={(event) => setQuantity(wholeNumber(event.target.value))} />
        </Field>
        <div className="flex items-end">
          <button className="btn btn-primary w-full" disabled={saving || !selected}>{saving ? 'جارٍ الإضافة…' : 'إضافة كمية'}</button>
        </div>
      </form>
      ) : null}
      {selected && (selected.sizes.length === 0 || selected.colors.length === 0) ? (
        <ErrorNote>
          أضف المقاسات والألوان في صفحة المنتج قبل تسجيل مخزون له.{' '}
          <Link to={`/products/${selected.id}`} className="font-semibold underline">فتح المنتج</Link>
        </ErrorNote>
      ) : null}
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      <div className="panel">
          <div className="flex flex-wrap items-center gap-2 rounded-t-[14px] border-b border-line bg-[#fbfbfc] px-3 py-2.5">
          <label className="relative min-w-52 flex-1">
            <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted" />
            <input className="field !min-h-9 ps-9 text-[13px]" placeholder="ابحث بالمنتج أو المقاس أو اللون" value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>
          <Dropdown
            label="الترتيب"
            icon={ArrowUpDown}
            value={sort}
            onChange={(next) => setParams((current) => writeParams(current, { sort: next, page: null }, { sort: 'quantity' }), { replace: true })}
            options={[
              { value: 'quantity', label: 'الكمية: الأقل' },
              { value: 'quantity-desc', label: 'الكمية: الأعلى' },
              { value: 'name', label: 'اسم المنتج' },
            ]}
          />
          <label className="flex h-9 items-center gap-2 rounded-lg border border-line-strong bg-white px-3 text-[13px]">
            <input
              type="checkbox"
              checked={onlyLow}
              onChange={(event) => setParams((current) => writeParams(current, { low: event.target.checked ? '1' : null, page: null }), { replace: true })}
            />
            5 أو أقل فقط
          </label>
          <span className="ms-auto text-xs text-muted">{loading ? 'جارٍ الجلب' : `${visible.length} صف`}</span>
          {filtered ? (
            <button type="button" className="text-xs font-medium text-accent hover:underline" onClick={() => setParams({}, { replace: true })}>مسح التصفية</button>
          ) : null}
          </div>
        {loading ? <TableSkeleton /> : visible.length === 0 ? <Empty>لا توجد كميات مطابقة.</Empty> : (
          <>
          <div ref={listRef} className="overflow-x-auto">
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
              {pageRows.map((row) => {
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
                        className="field !min-h-9 w-24"
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        maxLength={6}
                        aria-label="الكمية"
                        value={drafts[row.id] ?? String(row.quantity)}
                        onChange={(event) => setDrafts((current) => ({ ...current, [row.id]: wholeNumber(event.target.value) }))}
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
          </div>
          <Pagination
            page={page}
            pageCount={pageCount}
            from={(page - 1) * pageSize + 1}
            to={(page - 1) * pageSize + pageRows.length}
            total={visible.length}
            noun="صف"
            onPage={goToPage}
          />
          </>
        )}
      </div>
    </Page>
  )
}
