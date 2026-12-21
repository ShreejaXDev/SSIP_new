import { useQuery } from '@tanstack/react-query'
import { Eye, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Card, Notice, SelectField } from '../components/FormBits'
import {
  DataTable,
  EmptyState,
  FilterPanel,
  Modal,
  PageHeader,
  Pagination,
  SearchBar,
  StatusBadge,
  TablePageSkeleton,
} from '../components/ui'
import { errorMessage } from '../services/errors'
import { DIRECTORY_STALE_MS, REFERENCE_STALE_MS, fetchGet, queryKeys } from '../services/queries'

const PAGE_SIZE = 15

type Student = {
  id: string
  full_name: string
  enrollment_number: string
  roll_number: string
  division_id: string
  division_name?: string | null
  batch_name?: string | null
  email: string | null
  contact_number: string | null
  date_of_birth: string | null
  profile_photo_url: string | null
  is_active: boolean
}
type Division = { id: string; name: string; academic_year_id: string; semester_id: string }
type Item = { id: string; label: string }

export default function HodStudentsPage() {
  const [search, setSearch] = useState('')
  const [divisionId, setDivisionId] = useState('')
  const [yearId, setYearId] = useState('')
  const [semesterId, setSemesterId] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Student | null>(null)

  const filterParams = useMemo(() => {
    const p: { division_id?: string; academic_year_id?: string; semester_id?: string } = {}
    if (divisionId) p.division_id = divisionId
    if (yearId) p.academic_year_id = yearId
    if (semesterId) p.semester_id = semesterId
    return p
  }, [divisionId, yearId, semesterId])

  const divQ = useQuery({ queryKey: queryKeys.divisions, queryFn: () => fetchGet<Division[]>('/divisions'), staleTime: REFERENCE_STALE_MS })
  const yearQ = useQuery({ queryKey: queryKeys.academicYears, queryFn: () => fetchGet<Item[]>('/academic-years'), staleTime: REFERENCE_STALE_MS })
  const semQ = useQuery({
    queryKey: queryKeys.semesters,
    queryFn: () => fetchGet<{ id: string; number: number; name: string }[]>('/semesters'),
    staleTime: REFERENCE_STALE_MS,
  })
  const studentsQ = useQuery({
    queryKey: queryKeys.students(filterParams),
    queryFn: () => fetchGet<Student[]>('/students', filterParams),
    staleTime: DIRECTORY_STALE_MS,
  })

  const students = studentsQ.data ?? []
  const divisions = divQ.data ?? []
  const years = yearQ.data ?? []
  const semesters = useMemo(() => (semQ.data ?? []).map((x) => ({ id: x.id, label: x.name })), [semQ.data])
  const loading = studentsQ.isPending && !studentsQ.data
  const firstErr = studentsQ.error || divQ.error || yearQ.error || semQ.error
  const error = firstErr ? errorMessage(firstErr) : ''

  const divisionNames = useMemo(() => new Map(divisions.map((division) => [division.id, division.name])), [divisions])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return students
    return students.filter(
      (s) =>
        s.full_name.toLowerCase().includes(q) ||
        s.enrollment_number.toLowerCase().includes(q) ||
        s.roll_number.toLowerCase().includes(q),
    )
  }, [students, search])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Department Roster"
        eyebrowIcon={Users}
        title="Department Students"
        detail="Browse student records scoped strictly to divisions in your assigned department."
      />

      {error && <Notice tone="error">{error}</Notice>}

      <FilterPanel>
        <SearchBar
          value={search}
          onChange={(val) => {
            setSearch(val)
            setPage(1)
          }}
          placeholder="Search student by name, roll, enrollment…"
          className="min-w-[220px] flex-1"
        />
        <SelectField
          label="Academic year"
          value={yearId}
          onChange={(e) => {
            setYearId(e.target.value)
            setDivisionId('')
            setPage(1)
          }}
          className="w-full sm:w-44"
        >
          <option value="">All years</option>
          {years.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Semester"
          value={semesterId}
          onChange={(e) => {
            setSemesterId(e.target.value)
            setDivisionId('')
            setPage(1)
          }}
          className="w-full sm:w-44"
        >
          <option value="">All semesters</option>
          {semesters.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Division"
          value={divisionId}
          onChange={(e) => {
            setDivisionId(e.target.value)
            setPage(1)
          }}
          className="w-full sm:w-44"
        >
          <option value="">All divisions</option>
          {divisions
            .filter((d) => (!yearId || d.academic_year_id === yearId) && (!semesterId || d.semester_id === semesterId))
            .map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
        </SelectField>
      </FilterPanel>

      {loading ? (
        <TablePageSkeleton rows={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No students match the selected filters"
          description="Try clearing your search or selecting a different division."
        />
      ) : (
        <Card>
          <DataTable
            minWidth="min-w-[740px]"
            headers={
              <tr>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Enrollment</th>
                <th className="px-4 py-3">Roll</th>
                <th className="px-4 py-3">Division · Batch</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3 text-right">Details</th>
              </tr>
            }
          >
            {paginated.map((s) => (
              <tr key={s.id} className="hover:bg-[#FAF9F6]">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    {s.profile_photo_url ? (
                      <img loading="lazy" decoding="async" src={s.profile_photo_url} className="size-9 rounded-full object-cover" alt="" />
                    ) : (
                      <span className="grid size-9 place-items-center rounded-full bg-[#FDF2F4] text-xs font-bold text-[#800020] border border-[#F8C8D1]">
                        {s.full_name[0]}
                      </span>
                    )}
                    <span className="font-semibold text-[#1E293B]">{s.full_name}</span>
                  </div>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-[#475569]">{s.enrollment_number}</td>
                <td className="px-4 py-3 text-xs font-bold text-[#1E293B]">{s.roll_number}</td>
                <td className="px-4 py-3 text-xs font-semibold text-[#334155]">
                  Div {s.division_name ?? divisionNames.get(s.division_id) ?? '—'}
                  {s.batch_name ? <span className="ml-1.5 text-[#64748B]">· {s.batch_name}</span> : null}
                </td>
                <td className="px-4 py-3 text-xs text-[#64748B]">{s.email ?? '—'}</td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => setSelected(s)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs font-semibold text-[#334155] hover:border-[#F8C8D1] hover:bg-[#FDF2F4] hover:text-[#800020] cursor-pointer"
                  >
                    <Eye className="size-3.5" /> View
                  </button>
                </td>
              </tr>
            ))}
          </DataTable>
          <Pagination page={currentPage} totalPages={totalPages} totalItems={filtered.length} onPageChange={setPage} />
        </Card>
      )}

      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.full_name ?? 'Student Profile'}
        subtitle={selected ? `${selected.enrollment_number} · Roll ${selected.roll_number}` : ''}
      >
        {selected && (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#FAF9F6] p-4">
              <div>
                <p className="font-bold text-[#1E293B]">{selected.full_name}</p>
                <p className="text-xs text-[#64748B]">Division {divisionNames.get(selected.division_id) ?? '—'}</p>
              </div>
              <StatusBadge tone={selected.is_active ? 'green' : 'red'} dot>
                {selected.is_active ? 'Active' : 'Inactive'}
              </StatusBadge>
            </div>
            <div className="grid gap-3 text-sm sm:grid-cols-2">
              {[
                [
                  'Academic Year',
                  years.find((x) => x.id === divisions.find((d) => d.id === selected.division_id)?.academic_year_id)
                    ?.label ?? '—',
                ],
                [
                  'Semester',
                  semesters.find((x) => x.id === divisions.find((d) => d.id === selected.division_id)?.semester_id)
                    ?.label ?? '—',
                ],
                ['Email', selected.email ?? '—'],
                ['Contact Number', selected.contact_number ?? '—'],
                ['Date of Birth', selected.date_of_birth ?? '—'],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl border border-[#E2E8F0] p-3">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">{k}</p>
                  <p className="mt-1 font-medium text-[#1E293B]">{v}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
