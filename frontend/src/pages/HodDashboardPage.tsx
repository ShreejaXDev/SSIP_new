import { useEffect, useState } from 'react'
import { Card, Notice, PageTitle } from '../components/FormBits'
import { api } from '../services/api'
import { errorMessage } from '../services/errors'

type Summary = { department: string; faculty: number; divisions: number; students: number; weekly_lectures: number; lecture_sessions: number }
export default function HodDashboardPage() {
  const [summary, setSummary] = useState<Summary | null>(null)
  const [error, setError] = useState('')
  useEffect(() => { api.get<Summary>('/hod/dashboard').then(({ data }) => setSummary(data)).catch((reason) => setError(errorMessage(reason))) }, [])
  return <><PageTitle title={`HOD dashboard${summary ? ` · ${summary.department}` : ''}`} detail="Department overview and shortcuts for timetable oversight, students, faculty, and shared lecture workflows." />{error && <div className="mb-4"><Notice tone="error">{error}</Notice></div>}<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[['Faculty', summary?.faculty], ['Divisions', summary?.divisions], ['Students', summary?.students], ['Weekly lectures', summary?.weekly_lectures], ['Lecture sessions', summary?.lecture_sessions]].map(([label, value]) => <Card key={String(label)}><p className="text-xs uppercase tracking-wide text-[#82908a]">{label}</p><p className="mt-2 text-3xl font-semibold">{value ?? '—'}</p></Card>)}</div><Card className="mt-5"><h2 className="font-semibold">Department access</h2><p className="mt-2 text-sm leading-6 text-[#71827c]">HOD records and timetable operations are limited to divisions and faculty in the department assigned to your account. Faculty lecture, attendance, report, and history screens are shared.</p></Card></>
}
