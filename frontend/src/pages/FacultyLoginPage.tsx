import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Card, Field, Notice, primaryButton } from '../components/FormBits'
import { useAuth } from '../contexts/AuthContext'
import { errorMessage } from '../services/errors'

export default function FacultyLoginPage({ intendedRole = 'faculty' }: { intendedRole?: 'faculty' | 'hod' }) {
  const { user, login, logout } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  if (user?.role === intendedRole) return <Navigate to={`/${intendedRole}`} replace />
  if (user) return <main className="grid min-h-screen place-items-center bg-[#f4f5f0] p-6 text-center text-[#203330]"><div><h1 className="text-2xl font-semibold">{intendedRole === 'hod' ? 'HOD' : 'Faculty'} access required</h1><p className="mt-2 text-sm text-[#71827c]">This account cannot use this workspace.</p><button className="mt-5 underline" onClick={logout}>Sign out</button></div></main>

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('')
    try {
      const profile = await login(email, password)
      if (profile.role !== intendedRole) { logout(); setError(`This sign-in is for ${intendedRole === 'hod' ? 'HOD' : 'Faculty'} accounts.`); return }
      navigate(`/${intendedRole}`, { replace: true })
    } catch (reason) { setError(errorMessage(reason)) } finally { setBusy(false) }
  }
  return <main className="grid min-h-screen place-items-center bg-[#f4f5f0] px-5 py-12 text-[#203330]"><div className="w-full max-w-md"><div className="mb-7 text-center"><div className="mx-auto grid size-12 place-items-center rounded-2xl bg-[#193d38] font-semibold text-white">VD</div><p className="mt-4 text-sm text-[#6c7b75]">VargDarpan 2.0 · {intendedRole === 'hod' ? 'HOD' : 'Faculty'}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Sign in</h1></div><Card><form onSubmit={submit} className="space-y-5">{error && <Notice tone="error">{error}</Notice>}<Field label="Email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /><Field label="Password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /><button className={`${primaryButton} w-full`} disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button></form></Card></div></main>
}
