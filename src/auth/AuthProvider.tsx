import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, supabaseConfigError } from '../lib/supabase'
import { translateError } from '../lib/format'

type Notice = 'schema' | 'forbidden' | 'profile' | 'offline' | null

type AuthState = {
  ready: boolean
  email: string | null
  userId: string | null
  notice: Notice
  signIn: (email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

const noticeText: Record<Exclude<Notice, null>, string> = {
  schema: 'جداول لوحة التحكم غير موجودة بعد. نفّذ ملف الترحيل في Supabase أولًا.',
  forbidden: 'هذا الحساب غير مصرح له بإدارة المتجر.',
  profile: 'تعذر التحقق من صلاحية الحساب.',
  offline: 'الاتصال بالخادم بطيء أو مقطوع. تحقق من الإنترنت ثم أعد تحميل الصفحة.',
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(!supabase)
  const [email, setEmail] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [notice, setNotice] = useState<Notice>(null)
  const noticeRef = useRef<Notice>(null)
  const request = useRef(0)

  async function hydrate(session: Session | null) {
    const current = ++request.current
    if (!supabase || !session) {
      if (current !== request.current) return
      setEmail(null)
      setUserId(null)
      setNotice(noticeRef.current)
      setReady(true)
      return
    }

    // A slow connection must not leave the loading screen up forever: after
    // 10 s show the sign-in page with a notice, but keep waiting. If the
    // check finishes later, carry on as normal (the notice goes away).
    const slow = setTimeout(() => {
      if (current !== request.current) return
      setNotice('offline')
      setReady(true)
    }, 10_000)
    const { data, error } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', session.user.id)
      .maybeSingle()
    clearTimeout(slow)

    if (current !== request.current) return

    // A network failure is not a reason to sign the admin out: keep the
    // session and ask for a reload instead.
    const networkFailure = Boolean(error) && !error?.code && /fetch|network|timeout/i.test(error?.message ?? '')
    if (networkFailure) {
      setNotice('offline')
      setEmail(null)
      setUserId(null)
      setReady(true)
      return
    }

    const schemaMissing = error?.code === 'PGRST205' || Boolean(error?.message?.includes('schema cache'))
    if (error || data?.role !== 'admin') {
      noticeRef.current = schemaMissing ? 'schema' : error ? 'profile' : 'forbidden'
      await supabase.auth.signOut()
      return
    }

    noticeRef.current = null
    setNotice(null)
    setEmail(session.user.email ?? null)
    setUserId(session.user.id)
    setReady(true)
  }

  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      // Supabase holds its session lock while this callback runs; querying
      // here directly makes the query wait on that lock and stalls loading.
      setTimeout(() => void hydrate(session), 0)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const value = useMemo<AuthState>(() => ({
    ready,
    email,
    userId,
    notice,
    async signIn(nextEmail, password) {
      if (!supabase) throw new Error(supabaseConfigError ?? 'تعذر الاتصال.')
      noticeRef.current = null
      setNotice(null)
      const { data, error } = await supabase.auth.signInWithPassword({
        email: nextEmail.trim(),
        password,
      })
      if (error) throw new Error(translateError(error))
      await hydrate(data.session)
      if (noticeRef.current) throw new Error(noticeText[noticeRef.current])
    },
    async signOut() {
      noticeRef.current = null
      setNotice(null)
      await supabase?.auth.signOut()
    },
  }), [ready, email, userId, notice])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}
