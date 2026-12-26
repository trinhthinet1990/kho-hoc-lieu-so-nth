import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import type { Profile } from '../types/database'

interface AuthContextValue {
  session: Session | null
  user: User | null
  profile: Profile | null
  loading: boolean
  isAdminActive: boolean
  isReviewerOrAdminActive: boolean
  authError: string | null
  signInWithGoogle: () => Promise<void>
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [authError, setAuthError] = useState<string | null>(null)

  const user = session?.user ?? null
  const userId = user?.id ?? null

  // Chỉ đọc hồ sơ từ bảng profiles; tuyệt đối không lấy user_metadata.full_name ghi đè lại
  const loadProfileById = useCallback(async (uid: string): Promise<Profile | null> => {
    const { data, error } = await supabase
      .from('profiles')
      .select(
        'id, email, full_name, avatar_url, school_name, grade, class_name, student_type, role, status',
      )
      .eq('id', uid)
      .maybeSingle()

    if (error) {
      throw new Error(error.message)
    }

    return (data as Profile | null) ?? null
  }, [])

  const refreshProfile = useCallback(async () => {
    if (!isSupabaseConfigured || !userId) {
      setProfile(null)
      return
    }
    try {
      const nextProfile = await loadProfileById(userId)
      setProfile(nextProfile)
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Không thể tải hồ sơ người dùng.')
    }
  }, [loadProfileById, userId])

  useEffect(() => {
    if (!isSupabaseConfigured) return

    let isMounted = true

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!isMounted) return
        if (error) {
          setAuthError(error.message)
        }
        setSession(data.session)
        if (!data.session?.user) {
          setLoading(false)
        }
      })
      .catch((err: unknown) => {
        if (!isMounted) return
        setAuthError(err instanceof Error ? err.message : 'Không thể kiểm tra phiên đăng nhập.')
        setLoading(false)
      })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      if (!nextSession?.user) {
        setProfile(null)
        setLoading(false)
      }
    })

    return () => {
      isMounted = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!isSupabaseConfigured || !userId) return

    let isMounted = true

    Promise.resolve()
      .then(async () => {
        if (!isMounted) return
        setLoading(true)
        const nextProfile = await loadProfileById(userId)
        if (!isMounted) return
        setProfile(nextProfile)
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (!isMounted) return
        setAuthError(err instanceof Error ? err.message : 'Không thể tải thông tin tài khoản.')
        setLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [loadProfileById, userId])

  const signInWithGoogle = useCallback(async () => {
    if (!isSupabaseConfigured) return
    setAuthError(null)
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
      },
    })
    if (error) {
      setAuthError(error.message)
    }
  }, [])

  const signOut = useCallback(async () => {
    if (!isSupabaseConfigured) return
    setAuthError(null)
    const { error } = await supabase.auth.signOut()
    if (error) {
      setAuthError(error.message)
    }
  }, [])

  const isAdminActive = profile?.role === 'admin' && profile?.status === 'active'
  const isReviewerOrAdminActive =
    (profile?.role === 'reviewer' || profile?.role === 'admin') && profile?.status === 'active'

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        loading,
        isAdminActive,
        isReviewerOrAdminActive,
        authError,
        signInWithGoogle,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth phải được sử dụng bên trong AuthProvider.')
  }
  return ctx
}
