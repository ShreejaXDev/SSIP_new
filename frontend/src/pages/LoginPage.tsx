import { ArrowLeft, CheckCircle2, GraduationCap, Lock, Mail, ShieldCheck, UserCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Field, Notice, primaryButton } from '../components/FormBits'
import { BrandLogo } from '../components/ui'
import { useAuth, type AppUser } from '../contexts/AuthContext'
import { errorMessage } from '../services/errors'

type RoleOption = {
  value: AppUser['role']
  title: string
  subtitle: string
  icon: typeof ShieldCheck
}

const roles: RoleOption[] = [
  {
    value: 'admin',
    title: 'Admin',
    subtitle: 'System administration, staff, students & academic structure',
    icon: ShieldCheck,
  },
  {
    value: 'hod',
    title: 'HOD',
    subtitle: 'Department timetable, faculty directory & oversight',
    icon: UserCheck,
  },
  {
    value: 'faculty',
    title: 'Faculty',
    subtitle: 'My timetable, live lectures, attendance & reports',
    icon: GraduationCap,
  },
]

function homeForRole(role: AppUser['role']) {
  if (role === 'admin') return '/admin'
  if (role === 'hod') return '/hod'
  return '/faculty'
}

export default function LoginPage({ initialRole = 'admin' }: { initialRole?: AppUser['role'] }) {
  const { user, login, logout } = useAuth()
  const navigate = useNavigate()
  const [selectedRole, setSelectedRole] = useState<AppUser['role']>(initialRole)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (user) {
    return <Navigate to={homeForRole(user.role)} replace />
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const profile = await login(email, password, selectedRole)
      if (profile.role !== selectedRole) {
        logout()
        setError('Your account role does not match the selected role.')
        return
      }
      navigate(homeForRole(profile.role), { replace: true })
    } catch (reason) {
      setError(errorMessage(reason))
    } finally {
      setBusy(false)
    }
  }

  const activeMeta = roles.find((r) => r.value === selectedRole)!

  return (
    <main className="min-h-screen bg-[#FAF9F6] px-4 py-10 text-[#1E293B] sm:px-6">
      <div className="mx-auto max-w-4xl">
        <div className="mb-8 flex items-center justify-between">
          <BrandLogo to="/" subtitle="Institutional Portal" />
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#475569] transition hover:border-[#F8C8D1] hover:text-[#800020]"
          >
            <ArrowLeft className="size-3.5" />
            Back to Home
          </Link>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_1.05fr]">
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
            <p className="text-xs font-bold uppercase tracking-wider text-[#800020]">Step 1 · Select Your Role</p>
            <h1 className="font-academic mt-2 text-2xl font-bold text-[#1E293B]">Choose workspace access</h1>
            <p className="mt-1.5 text-sm text-[#64748B]">
              Select your institutional role before signing in. Your role is verified on the server.
            </p>

            <div className="mt-5 space-y-3">
              {roles.map((role) => {
                const Icon = role.icon
                const active = selectedRole === role.value
                return (
                  <button
                    key={role.value}
                    type="button"
                    onClick={() => {
                      setSelectedRole(role.value)
                      setError('')
                    }}
                    className={`flex w-full items-start gap-3.5 rounded-2xl border p-4 text-left transition cursor-pointer ${
                      active
                        ? 'border-[#800020] bg-[#FDF2F4] ring-2 ring-[#F8C8D1]'
                        : 'border-[#E2E8F0] bg-white hover:border-[#F8C8D1] hover:bg-[#FAF9F6]'
                    }`}
                  >
                    <div
                      className={`mt-0.5 rounded-xl border p-2.5 ${
                        active
                          ? 'border-[#800020] bg-[#800020] text-white'
                          : 'border-[#E2E8F0] bg-[#FAF9F6] text-[#64748B]'
                      }`}
                    >
                      <Icon className="size-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-sm font-bold ${active ? 'text-[#800020]' : 'text-[#1E293B]'}`}>
                          {role.title}
                        </span>
                        {active && <CheckCircle2 className="size-4 shrink-0 text-[#800020]" />}
                      </div>
                      <p className="mt-1 text-xs leading-5 text-[#64748B]">{role.subtitle}</p>
                    </div>
                  </button>
                )
              })}
            </div>
          </section>

          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:p-7">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#800020]">Step 2 · Credentials</p>
                <h2 className="font-academic mt-1 text-2xl font-bold text-[#1E293B]">
                  Sign in as {activeMeta.title}
                </h2>
              </div>
              <div className="rounded-xl border border-[#F8C8D1] bg-[#FDF2F4] p-2.5 text-[#800020]">
                <Lock className="size-5" />
              </div>
            </div>

            <form onSubmit={submit} className="mt-6 space-y-5">
              {error && <Notice tone="error">{error}</Notice>}

              <div className="relative">
                <Field
                  label="Institutional Email"
                  type="email"
                  autoComplete="username"
                  placeholder={`${selectedRole}@charusat.ac.in`}
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </div>

              <Field
                label="Password"
                type="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />

              <button type="submit" className={`${primaryButton} w-full py-3`} disabled={busy}>
                <Mail className="size-4" />
                {busy ? 'Verifying credentials…' : `Sign in to ${activeMeta.title} Portal`}
              </button>
            </form>

            <p className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-[#64748B]">
              Accounts are provisioned by your institution’s System Administrator.
            </p>
          </section>
        </div>
      </div>
    </main>
  )
}
