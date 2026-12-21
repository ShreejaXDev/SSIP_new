import { useQueryClient } from '@tanstack/react-query'
import { KeyRound, ShieldCheck, UserCog } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Card, Field, Notice, primaryButton } from '../components/FormBits'
import { PageHeader, StatusBadge, statusToneFor } from '../components/ui'
import { useAuth } from '../contexts/AuthContext'
import { api } from '../services/api'
import { errorMessage } from '../services/errors'
import { queryKeys } from '../services/queries'

export default function ProfilePage() {
  const { user, refreshUser } = useAuth()
  const queryClient = useQueryClient()
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)
    const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>
    if (!values.profile_photo_url) values.profile_photo_url = ''
    try {
      await api.patch('/auth/profile', values)
      await refreshUser()
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.adminFaculty }),
        queryClient.invalidateQueries({ queryKey: queryKeys.adminHods }),
        queryClient.invalidateQueries({ queryKey: queryKeys.hodFaculty }),
      ])
      setNotice('Profile updated successfully.')
    } catch (reason) {
      setError(errorMessage(reason))
    } finally {
      setBusy(false)
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)
    const form = event.currentTarget
    const values = Object.fromEntries(new FormData(form))
    if (values.new_password !== values.confirm_password) {
      setError('The new password entries do not match.')
      setBusy(false)
      return
    }
    try {
      await api.post('/auth/change-password', {
        current_password: values.current_password,
        new_password: values.new_password,
      })
      form.reset()
      setNotice('Password changed successfully.')
    } catch (reason) {
      setError(errorMessage(reason))
    } finally {
      setBusy(false)
    }
  }

  const initials =
    user?.full_name
      ?.split(' ')
      .map((n) => n[0])
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'US'

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Account Settings"
        eyebrowIcon={UserCog}
        title="My Profile"
        detail="Manage your institutional account details, profile photo, and security credentials."
      />

      {error && <Notice tone="error">{error}</Notice>}
      {notice && <Notice tone="success">{notice}</Notice>}

      <Card className="flex flex-wrap items-center justify-between gap-4 bg-[#FAF9F6]">
        <div className="flex items-center gap-4">
          {user?.profile_photo_url ? (
            <img
              src={user.profile_photo_url}
              alt={user.full_name}
              className="size-16 rounded-2xl border border-[#F8C8D1] object-cover"
            />
          ) : (
            <div className="grid size-16 place-items-center rounded-2xl bg-[#800020] text-lg font-bold text-white">
              {initials}
            </div>
          )}
          <div>
            <h2 className="font-academic text-xl font-bold text-[#1E293B]">{user?.full_name}</h2>
            <p className="text-sm text-[#64748B]">{user?.email}</p>
          </div>
        </div>
        {user?.role && (
          <StatusBadge tone={statusToneFor(user.role)} dot>
            {user.role.toUpperCase()}
          </StatusBadge>
        )}
      </Card>

      <div className="grid items-start gap-5 md:grid-cols-2">
        <Card>
          <div className="mb-4 flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
            <ShieldCheck className="size-4 text-[#800020]" />
            <h2 className="text-base font-bold text-[#1E293B]">Account Details</h2>
          </div>
          <form onSubmit={saveProfile} className="space-y-4">
            <Field label="Full name" name="full_name" required defaultValue={user?.full_name ?? ''} />
            <Field label="Email" name="email" type="email" required defaultValue={user?.email ?? ''} />
            <Field
              label="Profile photo URL"
              name="profile_photo_url"
              type="url"
              placeholder="https://..."
              defaultValue={user?.profile_photo_url ?? ''}
            />
            <button className={primaryButton} disabled={busy}>
              Save Profile
            </button>
          </form>
        </Card>

        <Card>
          <div className="mb-4 flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
            <KeyRound className="size-4 text-[#800020]" />
            <h2 className="text-base font-bold text-[#1E293B]">Change Password</h2>
          </div>
          <form onSubmit={changePassword} className="space-y-4">
            <Field
              label="Current password"
              name="current_password"
              type="password"
              autoComplete="current-password"
              required
            />
            <Field
              label="New password"
              name="new_password"
              type="password"
              autoComplete="new-password"
              minLength={12}
              required
            />
            <Field
              label="Confirm new password"
              name="confirm_password"
              type="password"
              autoComplete="new-password"
              minLength={12}
              required
            />
            <button className={primaryButton} disabled={busy}>
              Update Password
            </button>
          </form>
          <p className="mt-4 text-xs leading-5 text-[#64748B]">
            Passwords must be at least 12 characters and are stored as one-way Argon2 hashes.
          </p>
        </Card>
      </div>
    </div>
  )
}
