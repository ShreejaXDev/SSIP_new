import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, GraduationCap, Pencil, PlusCircle, Power, UserCheck } from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Field, Notice, SelectField, primaryButton, secondaryButton } from '../components/FormBits'
import {
  ConfirmationDialog,
  DataTable,
  EmptyState,
  FilterPanel,
  FormSection,
  Modal,
  PageHeader,
  Pagination,
  SearchBar,
  StatusBadge,
  TablePageSkeleton,
} from '../components/ui'
import { api } from '../services/api'
import { errorMessage } from '../services/errors'
import { DIRECTORY_STALE_MS, REFERENCE_STALE_MS, fetchGet, queryKeys } from '../services/queries'

type Department = { id: string; name: string; code: string }
type Staff = {
  id: string
  user_id: string
  full_name: string
  email: string
  employee_id: string
  department_id: string
  qualification: string | null
  specialization: string | null
  experience_years: number | null
  is_active: boolean
  designation?: string | null
  abbreviation?: string | null
  also_teaches?: boolean
  profile_photo_url?: string | null
  contact_number?: string | null
  address?: string | null
  degree?: string | null
  institution?: string | null
  gender?: string | null
  date_of_birth?: string | null
}

const PAGE_SIZE = 10

export default function StaffPage({ kind }: { kind: 'faculty' | 'hod' }) {
  const isFaculty = kind === 'faculty'
  const collection = isFaculty ? '/admin/faculty' : '/admin/hods'
  const staffKey = isFaculty ? queryKeys.adminFaculty : queryKeys.adminHods
  const title = isFaculty ? 'Faculty Management' : 'HOD Management'
  const singular = isFaculty ? 'Faculty' : 'HOD'
  const queryClient = useQueryClient()

  const [search, setSearch] = useState('')
  const [deptFilter, setDeptFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')
  const [page, setPage] = useState(1)
  const [mutationError, setMutationError] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)

  const [createOpen, setCreateOpen] = useState(false)
  const [viewTarget, setViewTarget] = useState<Staff | null>(null)
  const [editTarget, setEditTarget] = useState<Staff | null>(null)
  const [confirmTarget, setConfirmTarget] = useState<Staff | null>(null)

  const staffQuery = useQuery({
    queryKey: staffKey,
    queryFn: () => fetchGet<Staff[]>(collection),
    staleTime: DIRECTORY_STALE_MS,
  })
  const deptQuery = useQuery({
    queryKey: queryKeys.departments,
    queryFn: () => fetchGet<Department[]>('/departments'),
    staleTime: REFERENCE_STALE_MS,
  })

  const rows = staffQuery.data ?? []
  const departments = deptQuery.data ?? []
  const loading = (staffQuery.isPending && !staffQuery.data) || (deptQuery.isPending && !deptQuery.data)
  const error = mutationError || (staffQuery.error ? errorMessage(staffQuery.error) : '') || (deptQuery.error ? errorMessage(deptQuery.error) : '')

  const deptMap = useMemo(
    () => new Map(departments.map((department) => [department.id, `${department.code} · ${department.name}`])),
    [departments],
  )

  async function invalidateStaff() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: staffKey }),
      queryClient.invalidateQueries({ queryKey: queryKeys.adminDashboard }),
      queryClient.invalidateQueries({ queryKey: queryKeys.hodDashboard }),
      queryClient.invalidateQueries({ queryKey: queryKeys.hodFaculty }),
    ])
  }

  useEffect(() => {
    setSearch('')
    setDeptFilter('')
    setStatusFilter('all')
    setPage(1)
    setMutationError('')
    setSuccess('')
  }, [collection])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter((row) => {
      if (deptFilter && row.department_id !== deptFilter) return false
      if (statusFilter === 'active' && !row.is_active) return false
      if (statusFilter === 'inactive' && row.is_active) return false
      if (!q) return true
      return (
        row.full_name.toLowerCase().includes(q) ||
        row.email.toLowerCase().includes(q) ||
        row.employee_id.toLowerCase().includes(q) ||
        (row.abbreviation ?? '').toLowerCase().includes(q) ||
        (row.specialization ?? '').toLowerCase().includes(q)
      )
    })
  }, [rows, search, deptFilter, statusFilter])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMutationError('')
    setSuccess('')
    setBusy(true)
    const form = event.currentTarget
    const values = Object.fromEntries(new FormData(form))
    const body: Record<string, unknown> = { ...values }
    body.experience_years = values.experience_years ? Number(values.experience_years) : null
    for (const key of [
      'contact_number',
      'gender',
      'date_of_birth',
      'address',
      'profile_photo_url',
      'qualification',
      'specialization',
      'degree',
      'institution',
      'designation',
      'abbreviation',
    ]) {
      if (!body[key]) body[key] = null
    }
    body.is_active = values.is_active !== 'inactive'
    if (!isFaculty) body.also_teaches = values.also_teaches === 'on'
    try {
      await api.post(collection, body)
      form.reset()
      setCreateOpen(false)
      setSuccess(`${singular} account created successfully.`)
      await invalidateStaff()
    } catch (reason) {
      setMutationError(errorMessage(reason))
    } finally {
      setBusy(false)
    }
  }

  async function updateProfile(row: Staff, event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMutationError('')
    setSuccess('')
    setBusy(true)
    const form = event.currentTarget
    const values = Object.fromEntries(new FormData(form)) as Record<string, string>
    const body: Record<string, unknown> = { ...values }
    body.experience_years = values.experience_years ? Number(values.experience_years) : null
    for (const key of [
      'contact_number',
      'gender',
      'date_of_birth',
      'address',
      'profile_photo_url',
      'qualification',
      'specialization',
      'degree',
      'institution',
      'designation',
      'abbreviation',
    ]) {
      if (!body[key]) body[key] = null
    }
    if (!values.password) delete body.password
    try {
      await api.patch(`${collection}/${row.id}`, body)
      setEditTarget(null)
      setSuccess(`${singular} profile updated successfully.`)
      await invalidateStaff()
    } catch (reason) {
      setMutationError(errorMessage(reason))
    } finally {
      setBusy(false)
    }
  }

  async function toggleActive() {
    if (!confirmTarget) return
    setBusy(true)
    setMutationError('')
    try {
      await api.patch(`/users/${confirmTarget.user_id}`, { is_active: !confirmTarget.is_active })
      setSuccess(`Account ${confirmTarget.is_active ? 'deactivated' : 'reactivated'}.`)
      setConfirmTarget(null)
      await invalidateStaff()
    } catch (reason) {
      setMutationError(errorMessage(reason))
    } finally {
      setBusy(false)
    }
  }

  const activeCount = rows.filter((r) => r.is_active).length

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={isFaculty ? 'Staff Directory' : 'Department Heads'}
        eyebrowIcon={isFaculty ? GraduationCap : UserCheck}
        title={title}
        detail={
          isFaculty
            ? 'Register, search, and manage faculty profiles, qualifications, and department assignments.'
            : 'Create and manage Head of Department (HOD) accounts linked to institutional departments.'
        }
        actions={
          <button
            type="button"
            onClick={() => {
              setMutationError('')
              setCreateOpen(true)
            }}
            disabled={departments.length === 0}
            className={primaryButton}
          >
            <PlusCircle className="size-4" />
            Register {singular}
          </button>
        }
      />

      {error && <Notice tone="error">{error}</Notice>}
      {success && <Notice tone="success">{success}</Notice>}
      {departments.length === 0 && !loading && (
        <Notice>Create at least one department in Academic Structure before registering {singular} accounts.</Notice>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#E2E8F0] bg-white px-5 py-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Total {singular}s</p>
          <p className="mt-1 text-2xl font-extrabold text-[#1E293B]">{rows.length}</p>
        </div>
        <div className="rounded-2xl border border-[#E2E8F0] bg-white px-5 py-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Active Accounts</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-700">{activeCount}</p>
        </div>
        <div className="rounded-2xl border border-[#E2E8F0] bg-white px-5 py-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Inactive Accounts</p>
          <p className="mt-1 text-2xl font-extrabold text-[#64748B]">{rows.length - activeCount}</p>
        </div>
      </div>

      <FilterPanel>
        <SearchBar
          value={search}
          onChange={(val) => {
            setSearch(val)
            setPage(1)
          }}
          placeholder={`Search ${singular.toLowerCase()} by name, email, employee ID…`}
          className="min-w-[240px] flex-1"
        />
        <SelectField
          label="Department"
          value={deptFilter}
          onChange={(e) => {
            setDeptFilter(e.target.value)
            setPage(1)
          }}
          className="w-full sm:w-56"
        >
          <option value="">All departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.code} · {d.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')
            setPage(1)
          }}
          className="w-full sm:w-40"
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </SelectField>
      </FilterPanel>

      {loading ? (
        <TablePageSkeleton rows={6} withSummary />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={isFaculty ? GraduationCap : UserCheck}
          title={`No ${singular.toLowerCase()} accounts found`}
          description="Try adjusting your search or filters, or register a new account."
          action={
            departments.length > 0 && (
              <button type="button" onClick={() => setCreateOpen(true)} className={primaryButton}>
                <PlusCircle className="size-4" />
                Register {singular}
              </button>
            )
          }
        />
      ) : (
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
          <DataTable
            minWidth="min-w-[880px]"
            headers={
              <tr>
                <th className="px-4 py-3">{singular}</th>
                <th className="px-4 py-3">Employee ID</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Qualification</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            }
          >
            {paginated.map((row) => (
              <tr key={row.id} className="hover:bg-[#FAF9F6]">
                <td className="px-4 py-3.5">
                  <div className="flex items-center gap-3">
                    {row.profile_photo_url ? (
                      <img loading="lazy" decoding="async" src={row.profile_photo_url} alt="" className="size-10 rounded-full object-cover" />
                    ) : (
                      <div className="grid size-10 shrink-0 place-items-center rounded-full bg-[#FDF2F4] text-xs font-bold text-[#800020] border border-[#F8C8D1]">
                        {row.full_name.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="font-semibold text-[#1E293B]">{row.full_name}{row.abbreviation ? ` · ${row.abbreviation}` : ''}</p>
                      <p className="truncate text-xs text-[#64748B]">{row.email}</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3.5 font-mono text-xs font-semibold text-[#334155]">{row.employee_id}</td>
                <td className="px-4 py-3.5 text-xs text-[#475569]">{deptMap.get(row.department_id) ?? '—'}</td>
                <td className="px-4 py-3.5 text-xs text-[#475569]">
                  <p className="font-medium text-[#1E293B]">{row.qualification || '—'}</p>
                  {row.specialization && <p className="text-[#64748B]">{row.specialization}</p>}
                </td>
                <td className="px-4 py-3.5 text-xs text-[#475569]">{row.contact_number || '—'}</td>
                <td className="px-4 py-3.5">
                  <StatusBadge tone={row.is_active ? 'green' : 'red'} dot>
                    {row.is_active ? 'Active' : 'Inactive'}
                  </StatusBadge>
                </td>
                <td className="px-4 py-3.5">
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setViewTarget(row)}
                      title="View profile"
                      className="rounded-lg border border-[#E2E8F0] p-1.5 text-[#475569] hover:border-[#F8C8D1] hover:bg-[#FDF2F4] hover:text-[#800020] cursor-pointer"
                    >
                      <Eye className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditTarget(row)}
                      title="Edit profile"
                      className="rounded-lg border border-[#E2E8F0] p-1.5 text-[#475569] hover:border-[#F8C8D1] hover:bg-[#FDF2F4] hover:text-[#800020] cursor-pointer"
                    >
                      <Pencil className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmTarget(row)}
                      title={row.is_active ? 'Deactivate' : 'Reactivate'}
                      className="rounded-lg border border-[#E2E8F0] p-1.5 text-[#475569] hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                    >
                      <Power className="size-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </DataTable>

          <Pagination
            page={currentPage}
            totalPages={totalPages}
            totalItems={filtered.length}
            onPageChange={setPage}
          />
        </section>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={`Register ${singular}`}
        subtitle="Create a new institutional account with temporary credentials."
        maxWidth="max-w-3xl"
      >
        <form onSubmit={create} className="space-y-4">
          <FormSection title="Account & Role Assignment">
            <Field label="Full name" name="full_name" required maxLength={160} />
            <Field label="Faculty abbreviation" name="abbreviation" maxLength={20} />
            <Field label="Email" name="email" type="email" required />
            <Field label="Temporary password" name="password" type="password" minLength={12} required />
            <Field label="Employee ID" name="employee_id" required />
            <SelectField label="Department" name="department_id" required defaultValue="">
              <option value="" disabled>
                Select department
              </option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} · {d.name}
                </option>
              ))}
            </SelectField>
          </FormSection>

          <FormSection title="Academic & Professional Details">
            <Field label="Highest qualification" name="qualification" />
            <Field label="Designation" name="designation" />
            {!isFaculty && (
              <label className="flex items-center gap-2 text-sm font-medium text-[#334155] sm:col-span-2">
                <input name="also_teaches" type="checkbox" className="accent-[#800020]" /> Also assign as teaching faculty
              </label>
            )}
            <Field label="Specialization" name="specialization" />
            {isFaculty && (
              <>
                <Field label="Degree" name="degree" />
                <Field label="University / institution" name="institution" />
              </>
            )}
            <Field label="Experience (years)" name="experience_years" type="number" min={0} max={80} />
          </FormSection>

          <FormSection title="Personal & Contact Information">
            <Field label="Contact number" name="contact_number" type="tel" />
            <Field label="Date of birth" name="date_of_birth" type="date" />
            <Field label="Gender" name="gender" maxLength={40} />
            <Field label="Profile photo URL" name="profile_photo_url" type="url" className="sm:col-span-2" />
            <Field label="Address" name="address" maxLength={2000} className="sm:col-span-3" />
            <SelectField label="Account status" name="is_active" defaultValue="active">
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </SelectField>
          </FormSection>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className={secondaryButton}>
              Cancel
            </button>
            <button type="submit" disabled={busy} className={primaryButton}>
              {busy ? 'Creating…' : `Create ${singular} Account`}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={!!viewTarget}
        onClose={() => setViewTarget(null)}
        title={viewTarget?.full_name ?? `${singular} Profile`}
        subtitle={viewTarget ? `${viewTarget.employee_id} · ${deptMap.get(viewTarget.department_id) ?? ''}` : ''}
      >
        {viewTarget && (
          <div className="space-y-4">
            <div className="flex items-center gap-4 rounded-xl border border-[#E2E8F0] bg-[#FAF9F6] p-4">
              {viewTarget.profile_photo_url ? (
                <img loading="lazy" decoding="async" src={viewTarget.profile_photo_url} alt="" className="size-16 rounded-2xl object-cover" />
              ) : (
                <div className="grid size-16 place-items-center rounded-2xl bg-[#800020] text-lg font-bold text-white">
                  {viewTarget.full_name.slice(0, 1).toUpperCase()}
                </div>
              )}
              <div>
                <p className="text-base font-bold text-[#1E293B]">{viewTarget.full_name}</p>
                <p className="text-xs text-[#64748B]">{viewTarget.email}</p>
                <div className="mt-2">
                  <StatusBadge tone={viewTarget.is_active ? 'green' : 'red'} dot>
                    {viewTarget.is_active ? 'Active' : 'Inactive'}
                  </StatusBadge>
                </div>
              </div>
            </div>

            <div className="grid gap-3 text-sm sm:grid-cols-2">
              {[
                ['Employee ID', viewTarget.employee_id],
                ['Abbreviation', viewTarget.abbreviation ?? '—'],
                ['Designation', viewTarget.designation ?? '—'],
                ['Department', deptMap.get(viewTarget.department_id) ?? '—'],
                ['Qualification', viewTarget.qualification ?? '—'],
                ['Specialization', viewTarget.specialization ?? '—'],
                ...(isFaculty
                  ? [
                      ['Degree', viewTarget.degree ?? '—'],
                      ['Institution', viewTarget.institution ?? '—'],
                    ]
                  : [['Designation', viewTarget.designation ?? '—']]),
                ['Experience', viewTarget.experience_years != null ? `${viewTarget.experience_years} years` : '—'],
                ['Contact', viewTarget.contact_number ?? '—'],
                ['Gender', viewTarget.gender ?? '—'],
                ['Date of Birth', viewTarget.date_of_birth ?? '—'],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl border border-[#E2E8F0] p-3">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">{k}</p>
                  <p className="mt-1 font-medium text-[#1E293B]">{v}</p>
                </div>
              ))}
              {viewTarget.address && (
                <div className="rounded-xl border border-[#E2E8F0] p-3 sm:col-span-2">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">Address</p>
                  <p className="mt-1 font-medium text-[#1E293B]">{viewTarget.address}</p>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={!!editTarget}
        onClose={() => setEditTarget(null)}
        title={`Edit ${editTarget?.full_name ?? singular}`}
        maxWidth="max-w-3xl"
      >
        {editTarget && (
          <form onSubmit={(e) => void updateProfile(editTarget, e)} className="space-y-4">
            <FormSection title="Account & Credentials">
              <Field label="Full name" name="full_name" required defaultValue={editTarget.full_name} />
              <Field label="Faculty abbreviation" name="abbreviation" defaultValue={editTarget.abbreviation ?? ''} />
              <Field label="Email" name="email" type="email" required defaultValue={editTarget.email} />
              <Field label="New password (optional)" name="password" type="password" minLength={12} />
              <Field label="Employee ID" name="employee_id" required defaultValue={editTarget.employee_id} />
              <SelectField label="Department" name="department_id" required defaultValue={editTarget.department_id}>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} · {d.name}
                  </option>
                ))}
              </SelectField>
            </FormSection>

            <FormSection title="Professional & Contact">
              <Field label="Highest qualification" name="qualification" defaultValue={editTarget.qualification ?? ''} />
              {!isFaculty && <Field label="Academic designation" name="designation" defaultValue={editTarget.designation ?? ''} />}
              <Field label="Specialization" name="specialization" defaultValue={editTarget.specialization ?? ''} />
              {isFaculty && (
                <>
                  <Field label="Degree" name="degree" defaultValue={editTarget.degree ?? ''} />
                  <Field label="University / institution" name="institution" defaultValue={editTarget.institution ?? ''} />
                </>
              )}
              <Field label="Experience (years)" name="experience_years" type="number" min={0} max={80} defaultValue={editTarget.experience_years ?? ''} />
              <Field label="Contact number" name="contact_number" defaultValue={editTarget.contact_number ?? ''} />
              <Field label="Gender" name="gender" defaultValue={editTarget.gender ?? ''} />
              <Field label="Date of birth" name="date_of_birth" type="date" defaultValue={editTarget.date_of_birth ?? ''} />
              <Field label="Profile photo URL" name="profile_photo_url" type="url" defaultValue={editTarget.profile_photo_url ?? ''} className="sm:col-span-2" />
              <Field label="Address" name="address" defaultValue={editTarget.address ?? ''} className="sm:col-span-3" />
            </FormSection>

            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setEditTarget(null)} className={secondaryButton}>
                Cancel
              </button>
              <button type="submit" disabled={busy} className={primaryButton}>
                {busy ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmationDialog
        open={!!confirmTarget}
        onClose={() => setConfirmTarget(null)}
        onConfirm={() => void toggleActive()}
        busy={busy}
        title={confirmTarget?.is_active ? `Deactivate ${singular}` : `Reactivate ${singular}`}
        message={
          confirmTarget
            ? `Are you sure you want to ${confirmTarget.is_active ? 'deactivate' : 'reactivate'} ${confirmTarget.full_name}'s account?`
            : ''
        }
        confirmLabel={confirmTarget?.is_active ? 'Deactivate' : 'Reactivate'}
        tone={confirmTarget?.is_active ? 'danger' : 'primary'}
      />
    </div>
  )
}
