import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import type { Subject } from '../types/database'

interface SubjectsContextValue {
  subjects: Subject[]
  loading: boolean
  error: string | null
  refreshSubjects: () => Promise<void>
}

const SubjectsContext = createContext<SubjectsContextValue | undefined>(undefined)

async function fetchPublishedSubjects() {
  return supabase
    .from('subjects')
    .select('id, slug, name, description, icon, sort_order, is_published')
    .eq('is_published', true)
    .order('sort_order', { ascending: true })
}

export function SubjectsProvider({ children }: { children: ReactNode }) {
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [error, setError] = useState<string | null>(null)

  const refreshSubjects = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    const { data, error: queryError } = await fetchPublishedSubjects()
    if (queryError) {
      setError(queryError.message)
      setSubjects([])
    } else {
      setSubjects((data as Subject[]) ?? [])
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    if (!isSupabaseConfigured) return

    let isMounted = true

    fetchPublishedSubjects()
      .then(({ data, error: queryError }) => {
        if (!isMounted) return
        if (queryError) {
          setError(queryError.message)
          setSubjects([])
        } else {
          setSubjects((data as Subject[]) ?? [])
        }
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (!isMounted) return
        setError(err instanceof Error ? err.message : 'Không thể tải danh sách môn học.')
        setLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [])

  return (
    <SubjectsContext.Provider value={{ subjects, loading, error, refreshSubjects }}>
      {children}
    </SubjectsContext.Provider>
  )
}

export function useSubjects(): SubjectsContextValue {
  const ctx = useContext(SubjectsContext)
  if (!ctx) {
    throw new Error('useSubjects phải được sử dụng bên trong SubjectsProvider.')
  }
  return ctx
}
