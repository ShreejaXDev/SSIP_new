import { useQuery } from '@tanstack/react-query'
import { Eye, GraduationCap } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Card, Notice } from '../components/FormBits'
import { CardGridSkeleton, EmptyState, Modal, PageHeader, SearchBar, StatusBadge } from '../components/ui'
import { errorMessage } from '../services/errors'
import { DIRECTORY_STALE_MS, fetchGet, queryKeys } from '../services/queries'

type Faculty = {
  id: string
  full_name: string
  employee_id: string
  email: string
  contact_number: string | null
  qualification: string | null
  degree: string | null
  specialization: string | null
  experience_years: number | null
  profile_photo_url: string | null
  assignments: { subject: string; division: string; academic_year: string }[]
  timetable: { subject: string; division: string; day_of_week: number; starts_at: string; ends_at: string }[]
}

const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export default function HodFacultyPage() {
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Faculty | null>(null)

  const { data, isPending, error: queryError } = useQuery({
    queryKey: queryKeys.hodFaculty,
    queryFn: () => fetchGet<Faculty[]>('/hod/faculty'),
    staleTime: DIRECTORY_STALE_MS,
  })

  const faculty = data ?? []
  const loading = isPending && !data
  const error = queryError ? errorMessage(queryError) : ''

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return faculty
    return faculty.filter(
      (f) =>
        f.full_name.toLowerCase().includes(q) ||
        f.employee_id.toLowerCase().includes(q) ||
        (f.specialization ?? '').toLowerCase().includes(q),
    )
  }, [faculty, search])

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Department Faculty"
        eyebrowIcon={GraduationCap}
        title="Faculty Directory"
        detail="Inspect department faculty profiles, qualifications, assigned subjects, and weekly timetables."
      />

      {error && <Notice tone="error">{error}</Notice>}

      <SearchBar
        value={search}
        onChange={setSearch}
        placeholder="Search faculty by name, employee ID, or specialization…"
        className="max-w-md"
      />

      {loading ? (
        <CardGridSkeleton cards={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="No faculty records found"
          description="No active Faculty records match your search in this department."
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {filtered.map((f) => (
            <Card key={f.id} className="flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    {f.profile_photo_url ? (
                      <img loading="lazy" decoding="async" src={f.profile_photo_url} className="size-14 rounded-2xl object-cover" alt="" />
                    ) : (
                      <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-[#FDF2F4] text-lg font-bold text-[#800020] border border-[#F8C8D1]">
                        {f.full_name[0]}
                      </div>
                    )}
                    <div>
                      <h2 className="text-base font-bold text-[#1E293B]">{f.full_name}</h2>
                      <p className="font-mono text-xs text-[#64748B]">{f.employee_id}</p>
                      <p className="text-xs text-[#64748B]">{f.email}</p>
                    </div>
                  </div>
                  <StatusBadge tone="gold">{f.timetable.length} slots/wk</StatusBadge>
                </div>

                <div className="mt-4 grid gap-2 text-xs text-[#475569] sm:grid-cols-2">
                  <p>
                    <strong className="text-[#1E293B]">Qualification:</strong>{' '}
                    {[f.qualification, f.degree].filter(Boolean).join(' · ') || '—'}
                  </p>
                  <p>
                    <strong className="text-[#1E293B]">Specialization:</strong> {f.specialization || '—'}
                  </p>
                  <p>
                    <strong className="text-[#1E293B]">Experience:</strong>{' '}
                    {f.experience_years != null ? `${f.experience_years} yrs` : '—'}
                  </p>
                  <p>
                    <strong className="text-[#1E293B]">Contact:</strong> {f.contact_number || '—'}
                  </p>
                </div>

                <div className="mt-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Assigned Subjects</p>
                  {f.assignments.length === 0 ? (
                    <p className="mt-1 text-xs text-[#94A3B8]">No subject assignments</p>
                  ) : (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {f.assignments.map((a, idx) => (
                        <span
                          key={idx}
                          className="rounded-lg border border-[#E2E8F0] bg-[#FAF9F6] px-2.5 py-1 text-xs font-medium text-[#334155]"
                        >
                          {a.subject} · Div {a.division}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3">
                <span className="text-xs text-[#64748B]">{f.assignments.length} active assignments</span>
                <button
                  type="button"
                  onClick={() => setSelected(f)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#800020] hover:underline cursor-pointer"
                >
                  <Eye className="size-3.5" />
                  View Full Profile & Timetable
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.full_name ?? 'Faculty Profile'}
        subtitle={selected ? `${selected.employee_id} · ${selected.email}` : ''}
        maxWidth="max-w-3xl"
      >
        {selected && (
          <div className="space-y-5">
            <div className="grid gap-3 text-sm sm:grid-cols-2">
              {[
                ['Qualification', selected.qualification ?? '—'],
                ['Degree', selected.degree ?? '—'],
                ['Specialization', selected.specialization ?? '—'],
                ['Experience', selected.experience_years != null ? `${selected.experience_years} years` : '—'],
                ['Contact Number', selected.contact_number ?? '—'],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl border border-[#E2E8F0] p-3">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">{k}</p>
                  <p className="mt-1 font-medium text-[#1E293B]">{v}</p>
                </div>
              ))}
            </div>

            <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#64748B]">Weekly Timetable</h3>
              {selected.timetable.length === 0 ? (
                <p className="text-sm text-[#64748B]">No weekly lectures scheduled.</p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {selected.timetable.map((t, i) => (
                    <div
                      key={`${t.day_of_week}-${t.starts_at}-${i}`}
                      className="rounded-xl border border-[#E2E8F0] bg-[#FAF9F6] p-3 text-xs"
                    >
                      <p className="font-bold text-[#800020]">{days[t.day_of_week]}</p>
                      <p className="mt-0.5 font-mono text-[#475569]">
                        {t.starts_at.slice(0, 5)} – {t.ends_at.slice(0, 5)}
                      </p>
                      <p className="mt-1 font-semibold text-[#1E293B]">{t.subject}</p>
                      <p className="text-[#64748B]">Division {t.division}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
