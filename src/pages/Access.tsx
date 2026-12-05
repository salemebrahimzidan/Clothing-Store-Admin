import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Search, Users } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { Empty, ErrorNote, Page, Pill, TableSkeleton } from '../components/ui'
import { formatDate, roleLabel, searchTerm, translateError, type Profile } from '../lib/format'
import { useDebouncedParam } from '../lib/search'
import { supabase } from '../lib/supabase'

export default function Access() {
  const { email } = useAuth()
  const [rows, setRows] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useDebouncedParam(params, setParams)
  const filtered = params.size > 0

  useEffect(() => {
    if (!supabase) return
    void supabase
      .from('profiles')
      .select('id, email, role, created_at')
      // Customers are listed on the customers page; this page is for admin access only.
      .eq('role', 'admin')
      .order('created_at', { ascending: false })
      .then(({ data, error: loadError }) => {
        if (loadError) setError(translateError(loadError))
        else setRows((data ?? []) as Profile[])
        setLoading(false)
      })
  }, [])

  const visible = useMemo(() => {
    const term = searchTerm(query).toLowerCase()
    return rows.filter((profile) => !term || (profile.email ?? '').toLowerCase().includes(term))
  }, [rows, query])

  return (
    <Page
      title="الصلاحيات"
      description="حسابات المديرين فقط. الدور يُحدَّد من قاعدة البيانات ولا يمكن للمستخدم تغييره. حسابات العملاء في صفحة العملاء."
    >
      <article className="panel p-5">
        <p className="text-sm text-muted">الحساب الحالي</p>
        <p className="mt-1 text-lg font-semibold">{email}</p>
        <p className="mt-1 text-sm text-ok">مدير</p>
      </article>
      <div className="panel flex flex-wrap items-center gap-3 p-3">
        <label className="relative min-w-60 flex-1">
          <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted" />
          <input className="field ps-9" placeholder="ابحث في حسابات المديرين بالبريد" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <Link to="/customers" className="btn btn-ghost">
          <Users size={16} /> حسابات العملاء
        </Link>
      </div>
      <div className="flex items-center justify-between text-sm text-muted">
        <p>{loading ? 'جارٍ الجلب' : `${visible.length} حساب مدير`}</p>
        {filtered ? (
          <button type="button" className="text-olive" onClick={() => setParams({}, { replace: true })}>مسح التصفية</button>
        ) : null}
      </div>
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      <div className="panel overflow-x-auto">
        {loading ? <TableSkeleton rows={5} /> : visible.length === 0 ? <Empty>لا توجد ملفات مطابقة.</Empty> : (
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
