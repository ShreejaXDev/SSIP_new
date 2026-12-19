import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Card, Field, Notice, primaryButton } from '../components/FormBits'
import { useAuth, type AppUser } from '../contexts/AuthContext'
import { errorMessage } from '../services/errors'

const roles: { value: AppUser['role']; label: string; detail: string }[] = [
  { value: 'admin', label: 'Admin', detail: 'Institution management' },
  { value: 'hod', label: 'HOD', detail: 'Department oversight' },
  { value: 'faculty', label: 'Faculty', detail: 'Classes and reports' },
]

export default function LoginPage() {
  const { user, login, logout } = useAuth()
  const navigate = useNavigate()
  const [role, setRole] = useState<AppUser['role'] | null>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  if (user) return <Navigate to={user.role === 'admin' ? '/admin' : `/${user.role}`} replace />

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!role) return
    setError(''); setBusy(true)
    try {
      const profile = await login(email, password, role)
      navigate(profile.role === 'admin' ? '/admin' : `/${profile.role}`, { replace: true })
    } catch (reason) {
      logout()
      setError(errorMessage(reason))
    } finally { setBusy(false) }
  }

  return <main className="grid min-h-screen place-items-center bg-[#f4f6f3] px-5 py-10 text-[#1E293B]">
    <div className="w-full max-w-2xl">
      <header className="mb-7 text-center"><img src="/logo.png" alt="VargDarpan" className="mx-auto size-28 object-contain" /><p className="mt-3 text-sm text-[#6c7b75]">VargDarpan 2.0</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Sign in to your workspace</h1><p className="mt-2 text-sm text-[#64748B]">Choose your role to continue.</p></header>
      <div className="grid gap-3 sm:grid-cols-3" role="group" aria-label="Select your role">
        {roles.map((item) => <button key={item.value} type="button" aria-pressed={role === item.value} onClick={() => { setRole(item.value); setError('') }} className={`rounded-xl border p-4 text-left transition ${role === item.value ? 'border-[#800020] bg-[#fff7f8] ring-2 ring-[#800020]/15' : 'border-[#e1e7e2] bg-white hover:border-[#b5808f]'}`}><span className="block font-semibold">{item.label}</span><span className="mt-1 block text-xs text-[#64748B]">{item.detail}</span></button>)}
      </div>
      {role && <Card className="mt-4"><form onSubmit={submit} className="space-y-5">
        <div><h2 className="font-semibold">{role === 'hod' ? 'HOD' : role === 'admin' ? 'Admin' : 'Faculty'} sign in</h2><p className="mt-1 text-sm text-[#64748B]">Use the credentials assigned to your account.</p></div>
        {error && <Notice tone="error">{error}</Notice>}
        <Field label="Email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} />
        <Field label="Password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
        <button className={`${primaryButton} w-full`} disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form></Card>}
      <p className="mt-5 text-center text-xs text-[#83908a]">Accounts are provisioned by an authorized administrator.</p>
    </div>
  </main>
}
