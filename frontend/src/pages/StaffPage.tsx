import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Card, Field, Notice, PageTitle, SelectField, primaryButton } from '../components/FormBits'
import { api } from '../services/api'
import { errorMessage } from '../services/errors'

type Department = { id: string; name: string; code: string }
type Staff = { id: string; user_id: string; full_name: string; email: string; employee_id: string; department_id: string; qualification: string | null; specialization: string | null; experience_years: number | null; is_active: boolean; designation?: string | null; profile_photo_url?: string | null; contact_number?: string | null; address?: string | null; degree?: string | null; institution?: string | null; gender?: string | null; date_of_birth?: string | null }

export default function StaffPage({ kind }: { kind: 'faculty' | 'hod' }) {
  const isFaculty = kind === 'faculty'
  const collection = isFaculty ? '/admin/faculty' : '/admin/hods'
  const title = isFaculty ? 'Faculty management' : 'HOD management'
  const [rows, setRows] = useState<Staff[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(true)
  const deptMap = useMemo(() => new Map(departments.map((department) => [department.id, `${department.code} · ${department.name}`])), [departments])

  async function refresh() {
    setLoading(true); setError('')
    try {
      const [staffResult, departmentResult] = await Promise.all([api.get<Staff[]>(collection), api.get<Department[]>('/departments')])
      setRows(staffResult.data); setDepartments(departmentResult.data)
    } catch (reason) { setError(errorMessage(reason)) } finally { setLoading(false) }
  }
  useEffect(() => { void refresh() }, [collection])

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setSuccess('')
    const form = event.currentTarget
    const values = Object.fromEntries(new FormData(form))
    const body: Record<string, unknown> = { ...values }
    body.experience_years = values.experience_years ? Number(values.experience_years) : null
    for (const key of ['contact_number', 'gender', 'date_of_birth', 'address', 'profile_photo_url', 'qualification', 'specialization', 'degree', 'institution', 'designation']) if (!body[key]) body[key] = null
    try {
      await api.post(collection, body)
      form.reset(); setSuccess(`${isFaculty ? 'Faculty' : 'HOD'} account created.`); await refresh()
    } catch (reason) { setError(errorMessage(reason)) }
  }

  async function updateProfile(row: Staff, event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setSuccess('')
    const form = event.currentTarget
    const values = Object.fromEntries(new FormData(form)) as Record<string, string>
    const body: Record<string, unknown> = { ...values }
    if (values.experience_years) body.experience_years = Number(values.experience_years)
    else body.experience_years = null
    for (const key of ['contact_number', 'gender', 'date_of_birth', 'address', 'profile_photo_url', 'qualification', 'specialization', 'degree', 'institution', 'designation']) if (!body[key]) body[key] = null
    if (!values.password) delete body.password
    try { await api.patch(`${collection}/${row.id}`, body); setSuccess('Profile updated.'); await refresh() }
    catch (reason) { setError(errorMessage(reason)) }
  }

  async function toggleActive(row: Staff) {
    const action = row.is_active ? 'deactivate' : 'reactivate'
    if (!window.confirm(`Are you sure you want to ${action} ${row.full_name}'s account?`)) return
    setError('')
    try { await api.patch(`/users/${row.user_id}`, { is_active: !row.is_active }); setSuccess(`Account ${row.is_active ? 'deactivated' : 'reactivated'}.`); await refresh() }
    catch (reason) { setError(errorMessage(reason)) }
  }

  return <>
    <PageTitle title={title} detail={isFaculty ? 'Create and review faculty accounts and professional profiles.' : 'Create HOD accounts, each linked to one department.'} />
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(400px,.9fr)]">
      <Card>
        <h2 className="mb-4 font-semibold">Registered {isFaculty ? 'faculty' : 'HODs'}</h2>
        {error && <Notice tone="error">{error}</Notice>}{success && <div className="mb-4"><Notice tone="success">{success}</Notice></div>}
        {loading ? <p className="text-sm text-[#64748B]">Loading records…</p> : rows.length === 0 ? <p className="text-sm text-[#64748B]">No accounts registered yet.</p> : <div className="space-y-3">{rows.map((row) => <article key={row.id} className="rounded-xl border border-[#e4e9e5] p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div className="flex items-center gap-3">{row.profile_photo_url ? <img src={row.profile_photo_url} alt="" className="size-11 rounded-full object-cover" /> : <div className="grid size-11 place-items-center rounded-full bg-[#FDF2F4] font-semibold text-[#800020]">{row.full_name.slice(0, 1).toUpperCase()}</div>}<div><h3 className="font-medium">{row.full_name}</h3><p className="mt-1 text-xs text-[#64748B]">{row.employee_id} · {row.email}</p><p className="mt-1 text-xs text-[#64748B]">{deptMap.get(row.department_id) ?? '—'} · {row.qualification ?? 'Qualification not added'} · {row.specialization ?? 'No specialization'}</p></div></div><span className={`rounded-full px-2.5 py-1 text-xs ${row.is_active ? 'bg-emerald-50 text-emerald-800' : 'bg-stone-100 text-stone-600'}`}>{row.is_active ? 'Active' : 'Inactive'}</span></div><div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-3"><p className="text-xs text-[#64748B]">{row.contact_number ?? 'No contact number'}{row.experience_years != null ? ` · ${row.experience_years} years experience` : ''}{row.designation ? ` · ${row.designation}` : ''}</p><button className="text-sm font-medium text-[#800020]" onClick={() => void toggleActive(row)}>{row.is_active ? 'Deactivate' : 'Reactivate'}</button></div><details className="group mt-2"><summary className="cursor-pointer py-2 text-sm font-medium text-[#800020]">View / edit profile</summary><form onSubmit={(event) => void updateProfile(row, event)} className="grid gap-3 border-t border-[#E2E8F0] pt-4 sm:grid-cols-2"><Field label="Full name" name="full_name" required defaultValue={row.full_name} /><Field label="Email" name="email" type="email" required defaultValue={row.email} /><Field label="New password (optional)" name="password" type="password" minLength={12} /><Field label="Employee ID" name="employee_id" required defaultValue={row.employee_id} /><SelectField label="Department" name="department_id" required defaultValue={row.department_id}>{departments.map((department) => <option key={department.id} value={department.id}>{department.code} · {department.name}</option>)}</SelectField><Field label="Highest qualification" name="qualification" defaultValue={row.qualification ?? ''} />{!isFaculty && <Field label="Academic designation" name="designation" defaultValue={row.designation ?? ''} />}<Field label="Specialization" name="specialization" defaultValue={row.specialization ?? ''} />{isFaculty && <><Field label="Degree" name="degree" defaultValue={row.degree ?? ''} /><Field label="University / institution" name="institution" defaultValue={row.institution ?? ''} /></>}<Field label="Experience (years)" name="experience_years" type="number" min={0} max={80} defaultValue={row.experience_years ?? ''} /><Field label="Contact number" name="contact_number" defaultValue={row.contact_number ?? ''} /><Field label="Gender" name="gender" defaultValue={row.gender ?? ''} /><Field label="Date of birth" name="date_of_birth" type="date" defaultValue={row.date_of_birth ?? ''} /><Field label="Profile photo URL" name="profile_photo_url" type="url" defaultValue={row.profile_photo_url ?? ''} /><Field label="Address" name="address" defaultValue={row.address ?? ''} className="sm:col-span-2" /><button className={`${primaryButton} sm:col-span-2`}>Save profile</button></form></details></article>)}</div>}
      </Card>
      <Card>
        <h2 className="mb-1 font-semibold">Register {isFaculty ? 'faculty' : 'HOD'}</h2><p className="mb-5 text-sm text-[#78867f]">A temporary password is set by Admin and can be changed after account setup.</p>
        <form onSubmit={create} className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" name="full_name" required maxLength={160} />
          <Field label="Email" name="email" type="email" required />
          <Field label="Temporary password" name="password" type="password" minLength={12} required />
          <Field label="Employee ID" name="employee_id" required />
          <SelectField label="Department" name="department_id" required defaultValue=""><option value="" disabled>Select department</option>{departments.map((department) => <option key={department.id} value={department.id}>{department.code} · {department.name}</option>)}</SelectField>
          <Field label="Contact number" name="contact_number" type="tel" />
          <Field label="Date of birth" name="date_of_birth" type="date" />
          <Field label="Gender" name="gender" maxLength={40} />
          <Field label="Highest qualification" name="qualification" />
          {!isFaculty && <Field label="Academic designation" name="designation" />}
          <Field label="Specialization" name="specialization" />
          {isFaculty && <><Field label="Degree" name="degree" /><Field label="University / institution" name="institution" /></>}
          <Field label="Experience (years)" name="experience_years" type="number" min={0} max={80} />
          <Field label="Profile photo URL" name="profile_photo_url" type="url" className="sm:col-span-2" />
          <Field label="Address" name="address" maxLength={2000} className="sm:col-span-2" />
          <button className={`${primaryButton} sm:col-span-2`} disabled={departments.length === 0}>Create account</button>
          {departments.length === 0 && <p className="text-sm text-amber-800 sm:col-span-2">Create a department before registering staff.</p>}
        </form>
      </Card>
    </div>
  </>
}
