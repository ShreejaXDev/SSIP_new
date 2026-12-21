import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, clearReadCache } from '../services/api'

export type AppUser = { id: string; full_name: string; email: string; role: 'admin' | 'faculty' | 'hod'; is_active: boolean; profile_photo_url?: string | null }
type AuthContextValue = { user: AppUser | null; loading: boolean; login: (email: string, password: string, role: AppUser['role']) => Promise<AppUser>; refreshUser: () => Promise<void>; logout: () => void }
const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!sessionStorage.getItem('access_token')) { setLoading(false); return }
    api.get<AppUser>('/auth/me').then((response) => setUser(response.data)).catch(() => sessionStorage.removeItem('access_token')).finally(() => setLoading(false))
  }, [])

  const value = useMemo<AuthContextValue>(() => ({
    user,
    loading,
    async login(email, password, role) {
      clearReadCache()
      const { data } = await api.post<{ access_token: string }>('/auth/login', { email, password, role })
      sessionStorage.setItem('access_token', data.access_token)
      const profile = await api.get<AppUser>('/auth/me')
      setUser(profile.data)
      return profile.data
    },
    async refreshUser() { const profile = await api.get<AppUser>('/auth/me'); setUser(profile.data) },
    logout() { clearReadCache(); sessionStorage.removeItem('access_token'); setUser(null) },
  }), [user, loading])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
