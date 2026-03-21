import {
  createContext,
  startTransition,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { getSupabaseClient } from '../lib/supabase'
import { isSupabaseConfigured } from '../lib/env'

interface AuthContextValue {
  session: Session | null
  user: User | null
  loading: boolean
  authConfigured: boolean
  signIn: (email: string, password: string) => Promise<void>
  signUp: (email: string, password: string) => Promise<{ needsEmailConfirmation: boolean }>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const supabase = getSupabaseClient()

    if (!supabase) {
      setLoading(false)
      return
    }

    let active = true

    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) {
        return
      }

      if (error) {
        setSession(null)
        setLoading(false)
        return
      }

      startTransition(() => {
        setSession(data.session)
        setLoading(false)
      })
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) {
        return
      }

      startTransition(() => {
        setSession(nextSession)
        setLoading(false)
      })
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  const value = useMemo<AuthContextValue>(() => {
    return {
      session,
      user: session?.user ?? null,
      loading,
      authConfigured: isSupabaseConfigured,
      async signIn(email, password) {
        const supabase = getSupabaseClient()
        if (!supabase) {
          throw new Error('Supabase is not configured.')
        }

        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) {
          throw error
        }
      },
      async signUp(email, password) {
        const supabase = getSupabaseClient()
        if (!supabase) {
          throw new Error('Supabase is not configured.')
        }

        const { data, error } = await supabase.auth.signUp({ email, password })
        if (error) {
          throw error
        }

        return {
          needsEmailConfirmation: !data.session,
        }
      },
      async signOut() {
        const supabase = getSupabaseClient()
        if (!supabase) {
          return
        }

        const { error } = await supabase.auth.signOut()
        if (error) {
          throw error
        }
      },
    }
  }, [loading, session])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider.')
  }

  return context
}