import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { LayoutGrid, List, Pencil, Plus, Search, Star, Trash2, X, ArrowUpDown } from 'lucide-react'
import { ConfirmButton, Empty, ErrorNote, Page, Pagination, Spinner, Switch, Thumb, Dropdown } from '../components/ui'
import { asColors, categoryLabel, money, translateError, type Category, type Product } from '../lib/format'
import { useDebouncedParam, writeParams } from '../lib/search'
import { supabase } from '../lib/supabase'
import { clampPage, useFitPageSize } from '../lib/useFitPageSize'

type ProductRow = Product & { stock: number; options: number; inStock: number }
type Tab = 'all' | 'shown' | 'hidden' | 'out'
type Sort = 'newest' | 'name' | 'price-asc' | 'price-desc' | 'stock'

const filterDefaults = { tab: 'all', category: 'all', sort: 'newest', view: 'table', page: '1' }

const tabs: { id: Tab; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'shown', label: 'معروض' },
  { id: 'hidden', label: 'مخفي' },
  { id: 'out', label: 'نفد المخزون' },
]

function asTab(value: string | null): Tab {
  return value === 'shown' || value === 'hidden' || value === 'out' ? value : 'all'
}

function asCategory(value: string | null): 'all' | Category {
  return value === 'Women' || value === 'Men' ? value : 'all'
}

function asSort(value: string | null): Sort {
  return value === 'name' || value === 'price-asc' || value === 'price-desc' || value === 'stock' ? value : 'newest'
}

function matchesTab(product: ProductRow, tab: Tab) {
  if (tab === 'shown') return product.active
  if (tab === 'hidden') return !product.active
  if (tab === 'out') return product.stock === 0
  return true
}

export default function Products() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useDebouncedParam(params, setParams)
  const tab = asTab(params.get('tab'))
  const category = asCategory(params.get('category'))
  const sort = asSort(params.get('sort'))
  const view = params.get('view') === 'grid' ? 'grid' : 'table'
  const [rows, setRows] = useState<ProductRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  function setFilter(patch: Record<string, string>) {
    setParams((current) => writeParams(current, { page: '1', ...patch }, filterDefaults), { replace: true })
  }

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    let ignore = false

    async function load() {
      const [products, stock] = await Promise.all([
        client.from('products').select('*').order('created_at', { ascending: false }).limit(500),
        client.from('product_stock').select('product_id, quantity'),
      ])
      if (products.error) throw new Error(translateError(products.error))
      if (stock.error) throw new Error(translateError(stock.error))
      const totals = new Map<string, { stock: number; options: number; inStock: number }>()
      for (const item of stock.data ?? []) {
        const entry = totals.get(item.product_id) ?? { stock: 0, options: 0, inStock: 0 }
        const quantity = Number(item.quantity)
        entry.stock += quantity
        entry.options += 1
        if (quantity > 0) entry.inStock += 1
        totals.set(item.product_id, entry)
      }
      if (ignore) return
      setRows((products.data ?? []).map((product) => ({
        ...product,
        price: Number(product.price),
        sizes: product.sizes ?? [],
        colors: asColors(product.colors),
        ...(totals.get(product.id) ?? { stock: 0, options: 0, inStock: 0 }),
      })))
      setError(null)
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
  }, [tick])

  const term = (params.get('q') ?? '').trim().toLowerCase()
  const base = useMemo(
    () =>
      rows.filter((product) => {
        if (category !== 'all' && product.category !== category) return false
        if (!term) return true
        return [product.name, product.name_ar ?? '', product.slug ?? ''].some((value) => value.toLowerCase().includes(term))
      }),
    [rows, category, term],
  )
  const counts = useMemo(
    () => Object.fromEntries(tabs.map((item) => [item.id, base.filter((product) => matchesTab(product, item.id)).length])) as Record<Tab, number>,
    [base],
  )
  const visible = useMemo(() => {
    const list = base.filter((product) => matchesTab(product, tab))
    return [...list].sort((a, b) => {
      if (sort === 'name') return (a.name_ar || a.name).localeCompare(b.name_ar || b.name, 'ar')
      if (sort === 'price-asc') return a.price - b.price
      if (sort === 'price-desc') return b.price - a.price
      if (sort === 'stock') return a.stock - b.stock
      return b.created_at.localeCompare(a.created_at)
    })
  }, [base, tab, sort])
  const filtered = Boolean(term) || category !== 'all'
  const listRef = useRef<HTMLDivElement>(null)
  const hasRows = !loading && visible.length > 0
  // A page fills the screen; the rest go to the next page.
  const pageSize = useFitPageSize(listRef, { enabled: hasRows, layout: view })

  const pageCount = Math.max(1, Math.ceil(visible.length / pageSize))
  // Out-of-range pages (after a search or delete) fall back to the last page.
  const page = clampPage(params.get('page'), pageCount)
  const pageRows = visible.slice((page - 1) * pageSize, page * pageSize)

  async function patchProduct(id: string, patch: Partial<Pick<Product, 'active' | 'featured'>>) {
    if (!supabase) return
    const previous = rows
    setRows((current) => current.map((product) => (product.id === id ? { ...product, ...patch } : product)))
    const { error: updateError } = await supabase.from('products').update(patch).eq('id', id)
    if (updateError) {
      setRows(previous)
      setError(translateError(updateError))
    }
  }

  async function deleteProduct(id: string) {
    const { error: deleteError } = await supabase!.from('products').delete().eq('id', id)
    if (deleteError) throw new Error(translateError(deleteError))
    setTick((value) => value + 1)
  }

  return (
    <Page
      title="المنتجات"
      description="كل قطع المتجر. افتح أي منتج لتعديل صوره ومقاساته وألوانه وكمياته من مكان واحد."
      action={<Link to="/products/new" className="btn btn-primary"><Plus size={16} /> منتج جديد</Link>}
    >
      {error ? <ErrorNote>{error}</ErrorNote> : null}

      <div className="panel">
        <div className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line px-3 [scrollbar-width:none]" role="tablist" aria-label="تصفية المنتجات">
          {tabs.map((item) => {
            const active = tab === item.id
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter({ tab: item.id })}
                className={`-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-3 text-[13.5px] font-medium transition ${
                  active ? 'border-accent text-accent' : 'border-transparent text-muted hover:text-ink'
                }`}
              >
                {item.label}
                <span className={`rounded-full px-1.5 py-px text-[11px] tabular ${active ? 'bg-accent-soft text-accent' : 'bg-slate-100 text-muted'}`}>
                  {loading ? '–' : counts[item.id]}
                </span>
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-line bg-[#fbfbfc] px-3 py-2.5">
          <label className="relative min-w-52 flex-1">
            <Search size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-subtle" />
            <input
              className="field !min-h-9 ps-9 text-[13px]"
              placeholder="ابحث بالاسم أو الرابط…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <div className="flex rounded-lg border border-line-strong bg-white p-0.5" role="group" aria-label="القسم">
            {(['all', 'Women', 'Men'] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setFilter({ category: item })}
                className={`rounded-md px-3 py-1.5 text-[13px] font-medium transition ${
                  category === item ? 'bg-slate-900 text-white' : 'text-muted hover:text-ink'
                }`}
              >
                {item === 'all' ? 'كل الأقسام' : categoryLabel(item)}
              </button>
            ))}
          </div>
          <Dropdown
            label="الترتيب"
            icon={ArrowUpDown}
            value={sort}
            onChange={(next) => setFilter({ sort: next })}
            options={[
              { value: 'newest', label: 'الأحدث' },
              { value: 'name', label: 'الاسم' },
              { value: 'price-asc', label: 'السعر: الأقل' },
              { value: 'price-desc', label: 'السعر: الأعلى' },
              { value: 'stock', label: 'الكمية: الأقل' },
            ]}
          />
          <div className="flex rounded-lg border border-line-strong bg-white p-0.5" role="group" aria-label="طريقة العرض">
            <button type="button" onClick={() => setFilter({ view: 'table' })} className={`grid h-8 w-8 place-items-center rounded-md ${view === 'table' ? 'bg-slate-100 text-ink' : 'text-subtle hover:text-ink'}`} aria-label="عرض جدول" aria-pressed={view === 'table'}>
              <List size={16} />
            </button>
            <button type="button" onClick={() => setFilter({ view: 'grid' })} className={`grid h-8 w-8 place-items-center rounded-md ${view === 'grid' ? 'bg-slate-100 text-ink' : 'text-subtle hover:text-ink'}`} aria-label="عرض شبكة" aria-pressed={view === 'grid'}>
              <LayoutGrid size={16} />
            </button>
          </div>
          {filtered ? (
            <button type="button" className="inline-flex items-center gap-1 text-[13px] font-medium text-muted hover:text-ink" onClick={() => setParams(writeParams(params, { q: '', category: '' }), { replace: true })}>
              <X size={14} /> مسح
            </button>
          ) : null}
        </div>

        {loading ? <Spinner /> : visible.length === 0 ? (
          <Empty
            action={rows.length === 0
              ? <Link to="/products/new" className="btn btn-primary"><Plus size={16} /> إضافة أول منتج</Link>
              : <button type="button" className="btn btn-ghost" onClick={() => setParams({}, { replace: true })}>عرض كل المنتجات</button>}
          >
            {rows.length === 0 ? 'لا توجد منتجات بعد.' : 'لا توجد منتجات مطابقة.'}
          </Empty>
        ) : view === 'grid' ? (
          <div ref={listRef} className="grid grid-cols-2 gap-4 p-4 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
            {pageRows.map((product) => (
              <ProductCard key={product.id} product={product} onOpen={() => navigate(`/products/${product.id}`)} />
            ))}
          </div>
        ) : (
          <div ref={listRef} className="overflow-x-auto">
            <table className="grid-table min-w-[880px]">
              <thead>
                <tr>
                  <th>المنتج</th>
                  <th>القسم</th>
                  <th>السعر</th>
                  <th>المخزون</th>
                  <th>معروض</th>
                  <th>مميز</th>
                  <th className="w-24"><span className="sr-only">إجراءات</span></th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((product) => (
                  <tr key={product.id} className="group cursor-pointer" onClick={() => navigate(`/products/${product.id}`)}>
                    <td>
                      <div className="flex items-center gap-3">
                        <Thumb src={product.image} alt="" />
                        <div className="min-w-0">
                          <Link to={`/products/${product.id}`} className="block truncate font-semibold text-ink" onClick={(event) => event.stopPropagation()}>
                            {product.name_ar || product.name}
                          </Link>
                          <p className="truncate text-xs text-muted" dir="ltr">{product.name}</p>
                          <div className="mt-1 flex items-center gap-1">
                            {product.colors.slice(0, 5).map((color) => (
                              <span key={color.name} className="h-2.5 w-2.5 rounded-full ring-1 ring-black/10" style={{ background: color.hex || '#e5e7eb' }} title={color.name} />
                            ))}
                            <span className="ms-1 text-[11px] text-subtle">{product.sizes.length} مقاس · {product.colors.length} لون</span>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td><span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-ink-2">{categoryLabel(product.category)}</span></td>
                    <td className="font-semibold tabular">{money(product.price)}</td>
                    <td><StockCell product={product} /></td>
                    <td onClick={(event) => event.stopPropagation()}>
                      <Switch checked={product.active} label={product.active ? 'إخفاء من المتجر' : 'إظهار في المتجر'} onChange={(next) => void patchProduct(product.id, { active: next })} />
                    </td>
                    <td onClick={(event) => event.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => void patchProduct(product.id, { featured: !product.featured })}
                        className={`grid h-8 w-8 place-items-center rounded-lg transition hover:bg-amber-50 ${product.featured ? 'text-amber-500' : 'text-slate-300 hover:text-amber-500'}`}
                        aria-pressed={product.featured}
                        aria-label={product.featured ? 'إلغاء التمييز' : 'تمييز المنتج'}
                        title={product.featured ? 'مميز' : 'غير مميز'}
                      >
                        <Star size={17} fill={product.featured ? 'currentColor' : 'none'} />
                      </button>
                    </td>
                    <td>
                      <div className="flex justify-end gap-1 opacity-60 transition group-hover:opacity-100" onClick={(event) => event.stopPropagation()}>
                        <Link to={`/products/${product.id}`} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-slate-100 hover:text-ink" aria-label="تعديل" title="تعديل">
                          <Pencil size={16} />
                        </Link>
                        <ConfirmButton
                          label="حذف"
                          title={`حذف «${product.name_ar || product.name}»؟`}
                          body="سيُحذف المنتج وكل كمياته. الطلبات السابقة تحتفظ بنسخة من الاسم والسعر."
                          onConfirm={() => deleteProduct(product.id)}
                          className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-red-50 hover:text-clay"
                        >
                          <Trash2 size={16} />
                        </ConfirmButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && visible.length > 0 ? (
          <Pagination
            page={page}
            pageCount={pageCount}
            from={(page - 1) * pageSize + 1}
            to={(page - 1) * pageSize + pageRows.length}
            total={visible.length}
            noun="منتج"
            onPage={(next) => {
              setFilter({ page: String(next) })
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
          />
        ) : null}
      </div>
    </Page>
  )
}

function StockCell({ product }: { product: ProductRow }) {
  if (product.options === 0) return <span className="text-xs text-subtle">لا توجد خيارات</span>
  const share = (product.inStock / product.options) * 100
  const tone = product.stock === 0 ? 'bg-red-500' : share < 50 ? 'bg-amber-500' : 'bg-emerald-500'
  return (
    <div className="w-36">
      <div className="flex items-baseline justify-between gap-2 text-[13px]">
        {product.stock === 0 ? (
          <span className="font-semibold text-clay">نفد</span>
        ) : (
          <span className="font-semibold tabular">{product.stock} <span className="font-normal text-muted">قطعة</span></span>
        )}
        <span className="text-[11px] text-subtle tabular">{product.inStock}/{product.options}</span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100" title={`${product.inStock} من ${product.options} خيار متوفر`}>
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.max(share, product.stock === 0 ? 0 : 4)}%` }} />
      </div>
    </div>
  )
}

function ProductCard({ product, onOpen }: { product: ProductRow; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="group overflow-hidden rounded-xl border border-line bg-white text-start shadow-[var(--shadow-card)] transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative aspect-[4/5] overflow-hidden bg-slate-100">
        {product.image ? <img src={product.image} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" /> : null}
        <div className="absolute inset-x-2 top-2 flex justify-between">
          <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold backdrop-blur ${product.active ? 'bg-white/90 text-ok' : 'bg-slate-900/70 text-white'}`}>
            {product.active ? 'معروض' : 'مخفي'}
          </span>
          {product.featured ? (
            <span className="grid h-6 w-6 place-items-center rounded-md bg-white/90 text-amber-500"><Star size={13} fill="currentColor" /></span>
          ) : null}
        </div>
        {product.stock === 0 ? (
          <span className="absolute bottom-2 start-2 rounded-md bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white">نفد المخزون</span>
        ) : null}
      </div>
      <div className="p-3.5">
        <p className="truncate font-semibold">{product.name_ar || product.name}</p>
        <p className="truncate text-xs text-muted" dir="ltr">{product.name}</p>
        <div className="mt-2.5 flex items-center justify-between">
          <span className="font-bold tabular">{money(product.price)}</span>
          <span className="text-xs text-muted tabular">{product.stock} قطعة</span>
        </div>
      </div>
    </button>
  )
}
