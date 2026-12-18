import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Card, Field, Notice, PageTitle, SelectField, secondaryButton } from '../components/FormBits'
import { api } from '../services/api'
import { errorMessage } from '../services/errors'
import type { TimetableItem } from './FacultyDashboardPage'
import { useAuth } from '../contexts/AuthContext'

type HistoryRecord = { id: string; lecture_date: string; subject_id: string; subject: string; division_id: string; division: string; academic_year_id: string | null; topic: string | null; duration_minutes: number | null; total_students: number; present_students: number; absent_students: number; attendance_percentage: number | null; average_engagement: number | null; status: string }
type AcademicYear = { id: string; label: string }

export default function HistoryPage() {
  const [records, setRecords] = useState<HistoryRecord[]>([])
  const [timetable, setTimetable] = useState<TimetableItem[]>([])
  const [years, setYears] = useState<AcademicYear[]>([])
  const [subjectId, setSubjectId] = useState('')
  const [divisionId, setDivisionId] = useState('')
  const [yearId, setYearId] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const { user } = useAuth()
  const base = user?.role === 'hod' ? '/hod' : '/faculty'

  const subjectOptions = useMemo(() => [...new Map(timetable.map((item) => [item.subject_id, { id: item.subject_id, name: item.subject_name }])).values()], [timetable])
  const divisionOptions = useMemo(() => [...new Map(timetable.map((item) => [item.division_id, { id: item.division_id, name: item.division_name }])).values()], [timetable])

  async function load() {
    setLoading(true); setError('')
    try {
      const params: Record<string,string> = {}
      if (subjectId) params.subject_id = subjectId
      if (divisionId) params.division_id = divisionId
      if (yearId) params.academic_year_id = yearId
      if (dateFrom) params.date_from = dateFrom
      if (dateTo) params.date_to = dateTo
      const { data } = await api.get<HistoryRecord[]>('/faculty/history', { params })
      setRecords(data)
    } catch (reason) { setError(errorMessage(reason)) } finally { setLoading(false) }
  }

  useEffect(() => {
    Promise.all([api.get<TimetableItem[]>('/faculty/timetable'), api.get<AcademicYear[]>('/academic-years')]).then(([t, y]) => { setTimetable(t.data); setYears(y.data) }).catch((reason) => setError(errorMessage(reason))).finally(() => setLoading(false))
  }, [])
  useEffect(() => { void load() }, [subjectId, divisionId, yearId, dateFrom, dateTo])

  return <>
    <PageTitle title="Lecture history" detail="Completed and interrupted lecture sessions saved for your assigned timetable." />
    <Card className="mb-5"><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"><SelectField label="Subject" value={subjectId} onChange={(event) => setSubjectId(event.target.value)}><option value="">All assigned subjects</option>{subjectOptions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</SelectField><SelectField label="Division" value={divisionId} onChange={(event) => setDivisionId(event.target.value)}><option value="">All assigned divisions</option>{divisionOptions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</SelectField><SelectField label="Academic year" value={yearId} onChange={(event) => setYearId(event.target.value)}><option value="">All years</option>{years.map((year) => <option key={year.id} value={year.id}>{year.label}</option>)}</SelectField><Field label="From date" type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} /><Field label="To date" type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} /></div></Card>
    {error && <div className="mb-4"><Notice tone="error">{error}</Notice></div>}
    {loading ? <Card><p className="text-sm text-[#64748B]">Loading lecture history…</p></Card> : records.length === 0 ? <Card><h2 className="font-semibold">No lectures match these filters</h2><p className="mt-2 text-sm text-[#64748B]">Completed lecture sessions will appear here.</p></Card> : <Card><div className="overflow-x-auto"><table className="w-full min-w-[1050px] text-left text-sm"><thead className="border-b border-[#E2E8F0] text-xs uppercase tracking-wide text-[#64748B]"><tr><th className="py-3 pr-3">Date</th><th className="py-3 pr-3">Subject</th><th className="py-3 pr-3">Division</th><th className="py-3 pr-3">Topic</th><th className="py-3 pr-3">Duration</th><th className="py-3 pr-3">Students</th><th className="py-3 pr-3">Present / absent</th><th className="py-3 pr-3">Attendance</th><th className="py-3 pr-3">Engagement</th><th className="py-3 pr-3">Status</th><th className="py-3" /></tr></thead><tbody>{records.map((record) => <tr key={record.id} className="border-b border-[#E2E8F0]"><td className="py-3 pr-3">{new Date(record.lecture_date).toLocaleDateString()}</td><td className="py-3 pr-3">{record.subject}</td><td className="py-3 pr-3">{record.division}</td><td className="py-3 pr-3">{record.topic ?? '—'}</td><td className="py-3 pr-3">{record.duration_minutes == null ? '—' : `${record.duration_minutes} min`}</td><td className="py-3 pr-3">{record.total_students}</td><td className="py-3 pr-3">{record.present_students} / {record.absent_students}</td><td className="py-3 pr-3">{record.attendance_percentage == null ? '—' : `${record.attendance_percentage}%`}</td><td className="py-3 pr-3">{record.average_engagement == null ? 'Insufficient evidence' : `${(record.average_engagement * 100).toFixed(1)}%`}</td><td className="py-3 pr-3 capitalize">{record.status.replaceAll('_',' ')}</td><td className="py-3"><button className={secondaryButton} disabled={!['report_generated','completed'].includes(record.status)} onClick={() => navigate(`${base}/reports/${record.id}`)}>Open report</button></td></tr>)}</tbody></table></div></Card>}
  </>
}
