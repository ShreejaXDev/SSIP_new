import { useState, type FormEvent } from 'react'
import { Card, Field, Notice, PageTitle, primaryButton } from '../components/FormBits'
import { useAuth } from '../contexts/AuthContext'
import { api } from '../services/api'
import { errorMessage } from '../services/errors'

export default function ProfilePage() {
  const { user, refreshUser } = useAuth()
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setNotice(''); setBusy(true)
    const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>
    if (!values.profile_photo_url) values.profile_photo_url = ''
    try { await api.patch('/auth/profile', values); await refreshUser(); setNotice('Profile updated.') }
    catch (reason) { setError(errorMessage(reason)) } finally { setBusy(false) }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setNotice(''); setBusy(true)
    const form = event.currentTarget
    const values = Object.fromEntries(new FormData(form))
    if (values.new_password !== values.confirm_password) { setError('The new password entries do not match.'); setBusy(false); return }
    try { await api.post('/auth/change-password', { current_password: values.current_password, new_password: values.new_password }); form.reset(); setNotice('Password changed.') }
    catch (reason) { setError(errorMessage(reason)) } finally { setBusy(false) }
  }

  return <>
    <PageTitle title="Profile" detail="Update your Admin account details and password." />
    {error && <div className="mb-4"><Notice tone="error">{error}</Notice></div>}{notice && <div className="mb-4"><Notice tone="success">{notice}</Notice></div>}
    <div className="grid max-w-4xl items-start gap-5 md:grid-cols-2">
      <Card><h2 className="mb-4 font-semibold">Account details</h2><form onSubmit={saveProfile} className="space-y-4"><Field label="Full name" name="full_name" required defaultValue={user?.full_name ?? ''} /><Field label="Email" name="email" type="email" required defaultValue={user?.email ?? ''} /><Field label="Profile photo URL" name="profile_photo_url" type="url" defaultValue={user?.profile_photo_url ?? ''} /><button className={primaryButton} disabled={busy}>Save profile</button></form></Card>
      <Card><h2 className="mb-4 font-semibold">Change password</h2><form onSubmit={changePassword} className="space-y-4"><Field label="Current password" name="current_password" type="password" autoComplete="current-password" required /><Field label="New password" name="new_password" type="password" autoComplete="new-password" minLength={12} required /><Field label="Confirm new password" name="confirm_password" type="password" autoComplete="new-password" minLength={12} required /><button className={primaryButton} disabled={busy}>Change password</button></form><p className="mt-4 text-xs leading-5 text-[#85918b]">Passwords are stored as one-way Argon2 hashes. The account remains signed in after the password change.</p></Card>
    </div>
  </>
}
