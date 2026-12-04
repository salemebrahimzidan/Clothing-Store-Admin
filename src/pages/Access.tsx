import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Search } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { Empty, ErrorNote, Page, Pill, Spinner } from '../components/ui'
import { formatDate, roleLabel, searchTerm, translateError, type Profile } from '../lib/format'
import { useDebouncedParam, writeParams } from '../lib/search'
import { supabase } from '../lib/supabase'

export default function Access() {
  const { email } = useAuth()
  const [rows, setRows] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useDebouncedParam(params, setParams)
  const role = params.get('role') === 'admin' || params.get('role') === 'customer' ? params.get('role')! : 'all'
  const filtered = params.size > 0

  useEffect(() => {
    if (!supabase) return
    void supabase
      .from('profiles')
      .select('id, email, role, created_at')
      .order('created_at', { ascending: false })
      .then(({ data, error: loadError }) => {
        if (loadError) setError(translateError(loadError))
        else setRows((data ?? []) as Profile[])
        setLoading(false)
      })
  }, [])

  const visible = useMemo(() => {
    const term = searchTerm(query).toLowerCase()
    return rows.filter((profile) => {
      const matchesRole = role === 'all' || profile.role === role
      const matchesTerm = !term || (profile.email ?? '').toLowerCase().includes(term)
      return matchesRole && matchesTerm
    })
  }, [rows, query, role])

  return (
    <Page
      title="الصلاحيات"
      description="الدور يُحدَّد من قاعدة البيانات عند إنشاء الحساب. لا يمكن للمستخدم تغييره من هذه اللوحة."
    >
      <article className="panel p-5">
        <p className="text-sm text-muted">الحساب الحالي</p>
        <p className="mt-1 text-lg font-semibold">{email}</p>
        <p className="mt-1 text-sm text-ok">مدير</p>
      </article>
      <div className="panel grid gap-3 p-3 md:grid-cols-[1.4fr_0.7fr]">
        <label className="relative">
          <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted" />
          <input className="field ps-9" placeholder="ابحث بالبريد" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <select className="field" value={role} onChange={(event) => setParams((current) => writeParams(current, { role: event.target.value }, { role: 'all' }), { replace: true })}>
          <option value="all">كل الأدوار</option>
          <option value="admin">مدير</option>
          <option value="customer">عميل</option>
        </select>
      </div>
      <div className="flex items-center justify-between text-sm text-muted">
        <p>{loading ? 'جارٍ التحميل…' : `${visible.length} حساب`}</p>
        {filtered ? (
          <button type="button" className="text-olive" onClick={() => setParams({}, { replace: true })}>مسح التصفية</button>
        ) : null}
      </div>
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      <div className="panel overflow-x-auto">
        {loading ? <Spinner /> : visible.length === 0 ? <Empty>لا توجد ملفات مطابقة.</Empty> : (
          <table className="grid-table min-w-[640px]">
            <thead>
              <tr>
                <th>البريد</th>
                <th>الدور</th>
                <th>تاريخ الربط</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((profile) => (
                <tr key={profile.id}>
                  <td>{profile.email || '—'}</td>
                  <td><Pill tone={profile.role === 'admin' ? 'gold' : 'muted'}>{roleLabel(profile.role)}</Pill></td>
                  <td className="text-sm text-muted">{formatDate(profile.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Page>
  )
}
