import { useEffect, useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { ErrorNote, SplashScreen } from '../components/ui'
import { supabase, supabaseConfigError } from '../lib/supabase'

export default function Login() {
  const { ready, email, notice, signIn } = useAuth()
  const [address, setAddress] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [schemaMissing, setSchemaMissing] = useState(false)

  useEffect(() => {
    document.title = 'تسجيل الدخول · لوحة المتجر'
  }, [])

  useEffect(() => {
    if (!supabase) return
    void supabase.from('products').select('id').limit(1).then(({ error: schemaError }) => {
      setSchemaMissing(schemaError?.code === 'PGRST205' || Boolean(schemaError?.message?.includes('schema cache')))
    })
  }, [])

  if (!ready) return <SplashScreen />
  if (email) return <Navigate to="/" replace />

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await signIn(address, password)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'تعذر تسجيل الدخول.')
    } finally {
      setBusy(false)
    }
  }

  const banner =
    supabaseConfigError
    ?? (schemaMissing || notice === 'schema'
      ? 'جداول لوحة التحكم غير موجودة بعد في مشروع Supabase الحالي. نفّذ ملف الترحيل من SQL Editor، ثم أنشئ حساب المدير من Authentication.'
      : notice === 'forbidden'
        ? 'هذا الحساب غير مصرح له بإدارة المتجر.'
        : notice === 'offline'
          ? 'الاتصال بالخادم بطيء أو مقطوع. تحقق من الإنترنت ثم أعد تحميل الصفحة.'
          : null)

  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="hidden flex-col justify-between bg-olive px-12 py-12 text-[#f6f1ea] lg:flex">
        <p className="text-sm tracking-[0.22em] text-gold">CLOTHING STORE</p>
        <div>
          <h1 className="max-w-md text-5xl font-semibold leading-tight">إدارة المتجر من لوحة واحدة.</h1>
          <p className="mt-5 max-w-sm text-sm leading-7 text-white/75">
            المنتجات، الكميات، الطلبات، وبيانات العملاء. الدخول مقصور على حساب المدير.
          </p>
        </div>
        <p className="text-xs text-white/50">لوحة مستقلة عن واجهة المتجر</p>
      </section>

      <section className="flex items-center justify-center px-5 py-12">
        <form onSubmit={onSubmit} className="w-full max-w-md">
          <p className="text-sm text-gold lg:hidden">لوحة المتجر</p>
          <h2 className="mt-2 text-3xl font-semibold">تسجيل الدخول</h2>
          <p className="mt-2 text-sm text-muted">استخدم بريد المدير وكلمة المرور الخاصة به.</p>

          {banner ? <div className="mt-5"><ErrorNote>{banner}</ErrorNote></div> : null}
          {error ? <div className="mt-4"><ErrorNote>{error}</ErrorNote></div> : null}

          <label className="mt-6 block text-sm font-medium">
            البريد الإلكتروني
            <input
              className="field mt-1.5"
              type="email"
              autoComplete="username"
              required
              value={address}
              onChange={(event) => setAddress(event.target.value)}
            />
          </label>
          <label className="mt-4 block text-sm font-medium">
            كلمة المرور
            <input
              className="field mt-1.5"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          <button
            type="button"
            className="mt-2 text-xs text-muted"
            onClick={() => setShowPassword((value) => !value)}
          >
            {showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
          </button>
          <button className="btn btn-primary mt-6 w-full" type="submit" disabled={busy || Boolean(supabaseConfigError)}>
            {busy ? 'جارٍ التحقق…' : 'دخول'}
          </button>
        </form>
      </section>
    </main>
  )
}
