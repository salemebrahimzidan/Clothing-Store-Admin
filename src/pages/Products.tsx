import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Plus, Search } from 'lucide-react'
import { ConfirmButton, Empty, ErrorNote, Page, Pill, Spinner, Thumb } from '../components/ui'
import { asColors, categoryLabel, categories, money, searchTerm, translateError, type Category, type Product } from '../lib/format'
import { useDebouncedParam, writeParams } from '../lib/search'
import { supabase } from '../lib/supabase'

type ProductRow = Product & { stock: number }

const filterDefaults = { category: 'all', visibility: 'all', sort: 'newest' }

function asCategory(value: string | null): 'all' | Category {
  return value === 'Women' || value === 'Men' ? value : 'all'
}

function asVisibility(value: string | null): 'all' | 'shown' | 'hidden' {
  return value === 'shown' || value === 'hidden' ? value : 'all'
}

function asSort(value: string | null) {
  return value === 'name' || value === 'price-asc' || value === 'price-desc' ? value : 'newest'
}

export default function Products() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useDebouncedParam(params, setParams)
  const category = asCategory(params.get('category'))
  const visibility = asVisibility(params.get('visibility'))
  const sort = asSort(params.get('sort'))
  const [rows, setRows] = useState<ProductRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const filtered = params.size > 0

  function setFilter(patch: Record<string, string>) {
    setParams((current) => writeParams(current, patch, filterDefaults), { replace: true })
  }

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    let ignore = false
    const term = searchTerm(params.get('q') ?? '')

    async function load() {
      setLoading(true)
      let request = client.from('products').select('*')
      if (term) request = request.ilike('name', `%${term}%`)
      if (category !== 'all') request = request.eq('category', category)
      if (visibility === 'shown') request = request.eq('active', true)
      if (visibility === 'hidden') request = request.eq('active', false)
      if (sort === 'name') request = request.order('name')
      else if (sort === 'price-asc') request = request.order('price')
      else if (sort === 'price-desc') request = request.order('price', { ascending: false })
      else request = request.order('created_at', { ascending: false })

      const [products, stock] = await Promise.all([
        request.limit(200),
        client.from('product_stock').select('product_id, quantity'),
      ])
      if (products.error) throw new Error(translateError(products.error))
      if (stock.error) throw new Error(translateError(stock.error))
      const totals = new Map<string, number>()
      for (const item of stock.data ?? []) {
        totals.set(item.product_id, (totals.get(item.product_id) ?? 0) + Number(item.quantity))
      }
      if (ignore) return
      setRows((products.data ?? []).map((product) => ({
        ...product,
        price: Number(product.price),
        sizes: product.sizes ?? [],
        colors: asColors(product.colors),
        stock: totals.get(product.id) ?? 0,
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
  }, [params, category, visibility, sort, tick])

  return (
    <Page
      title="المنتجات"
      description="إضافة القطع وتعديلها وحذفها. الألوان والمقاسات تُحفظ مع المنتج."
      action={<Link to="/products/new" className="btn btn-primary"><Plus size={16} /> منتج جديد</Link>}
    >
      <div className="panel grid gap-3 p-3 md:grid-cols-[1.4fr_0.7fr_0.7fr_0.8fr]">
        <label className="relative">
          <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted" />
          <input className="field ps-9" placeholder="ابحث بالاسم" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <select className="field" value={category} onChange={(event) => setFilter({ category: event.target.value })}>
          <option value="all">كل الأقسام</option>
          {categories.map((item) => <option key={item} value={item}>{categoryLabel(item)}</option>)}
        </select>
        <select className="field" value={visibility} onChange={(event) => setFilter({ visibility: event.target.value })}>
          <option value="all">كل الحالات</option>
          <option value="shown">معروض</option>
          <option value="hidden">مخفي</option>
        </select>
        <select className="field" value={sort} onChange={(event) => setFilter({ sort: event.target.value })}>
          <option value="newest">الأحدث</option>
          <option value="name">الاسم</option>
          <option value="price-asc">السعر: الأقل</option>
          <option value="price-desc">السعر: الأعلى</option>
        </select>
      </div>
      <div className="flex items-center justify-between text-sm text-muted">
        <p>{loading ? 'جارٍ التحميل…' : `${rows.length} منتج`}</p>
        {filtered ? (
          <button type="button" className="text-olive" onClick={() => setParams({}, { replace: true })}>مسح التصفية</button>
        ) : null}
      </div>
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      <div className="panel overflow-x-auto">
        {loading ? <Spinner /> : rows.length === 0 ? (
          <Empty action={filtered
            ? <button type="button" className="btn btn-ghost" onClick={() => setParams({}, { replace: true })}>عرض كل المنتجات</button>
            : <Link to="/products/new" className="btn btn-primary">إضافة أول منتج</Link>
          }>
            {filtered ? 'لا توجد منتجات مطابقة.' : 'لا توجد منتجات بعد.'}
          </Empty>
        ) : (
          <table className="grid-table min-w-[760px]">
            <thead>
              <tr>
                <th>المنتج</th>
                <th>القسم</th>
                <th>السعر</th>
                <th>الكمية</th>
                <th>الحالة</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((product) => (
                <tr key={product.id} className="cursor-pointer" onClick={() => navigate(`/products/${product.id}`)}>
                  <td>
                    <div className="flex items-center gap-3">
                      <Thumb src={product.image} alt="" />
                      <div className="min-w-0">
                        <Link to={`/products/${product.id}`} className="font-medium hover:underline" onClick={(event) => event.stopPropagation()}>{product.name_ar || product.name}</Link>
                        {product.name_ar ? <p className="text-xs text-muted" dir="ltr">{product.name}</p> : null}
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {product.colors.slice(0, 4).map((color) => (
                            <span key={color.name} className="h-2.5 w-2.5 rounded-full border border-line" style={{ background: color.hex || '#1b1916' }} title={color.name} />
                          ))}
                          {product.sizes.length > 0 ? <span className="text-xs text-muted">{product.sizes.join(' · ')}</span> : null}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>{categoryLabel(product.category)}</td>
                  <td>{money(product.price)}</td>
                  <td className={product.stock === 0 ? 'font-semibold text-clay' : product.stock <= 5 ? 'font-semibold text-[#7a5b24]' : ''}>{product.stock}</td>
                  <td>
                    <div className="flex flex-wrap gap-1.5">
                      <Pill tone={product.active ? 'ok' : 'muted'}>{product.active ? 'معروض' : 'مخفي'}</Pill>
                      {product.featured ? <Pill tone="gold">مميز</Pill> : null}
                    </div>
                  </td>
                  <td>
                    <div className="flex justify-end gap-2" onClick={(event) => event.stopPropagation()}>
                      <Link to={`/products/${product.id}`} className="btn btn-ghost px-3">تعديل</Link>
                      <ConfirmButton
                        label="حذف"
                        title="حذف المنتج"
                        body="سيُحذف المنتج وكمياته. الطلبات السابقة تحتفظ بنسخة من الاسم والسعر."
                        onConfirm={async () => {
                          const { error: deleteError } = await supabase!.from('products').delete().eq('id', product.id)
                          if (deleteError) throw new Error(translateError(deleteError))
                          setTick((value) => value + 1)
                        }}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Page>
  )
}
