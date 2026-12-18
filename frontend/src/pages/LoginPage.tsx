import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Card, Field, Notice, primaryButton } from '../components/FormBits'
import { useAuth } from '../contexts/AuthContext'
import { errorMessage } from '../services/errors'

export default function LoginPage() {
  const { user, login, logout } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  if (user?.role === 'admin') return <Navigate to="/" replace />
  if (user) return <main className="grid min-h-screen place-items-center bg-[#f4f5f0] px-5 text-center text-[#203330]"><div><h1 className="text-2xl font-semibold">Admin access required</h1><p className="mt-2 text-sm text-[#71827c]">This account is not authorized for the Admin panel.</p><button className="mt-5 underline" onClick={logout}>Sign out</button></div></main>

  async function submit(event: FormEvent) {
    event.preventDefault(); setError(''); setBusy(true)
    try {
      const profile = await login(email, password)
      if (profile.role !== 'admin') { logout(); setError('This sign-in is for Admin accounts.'); return }
      navigate('/', { replace: true })
    } catch (reason) { setError(errorMessage(reason)) } finally { setBusy(false) }
  }

  return <main className="grid min-h-screen place-items-center bg-[#f4f5f0] px-5 py-12 text-[#203330]">
    <div className="w-full max-w-md">
      <div className="mb-7 text-center"><div className="mx-auto grid size-12 place-items-center rounded-2xl bg-[#193d38] font-semibold text-white">VD</div><p className="mt-4 text-sm text-[#6c7b75]">VargDarpan 2.0 · Administration</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Welcome back</h1></div>
      <Card><form onSubmit={submit} className="space-y-5">
        {error && <Notice tone="error">{error}</Notice>}
        <Field label="Email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} />
        <Field label="Password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
        <button className={`${primaryButton} w-full`} disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form></Card>
      <p className="mt-5 text-center text-xs text-[#83908a]">Admin accounts are provisioned by an authorized system operator.</p>
    </div>
  </main>
}
