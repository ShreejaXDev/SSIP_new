import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Card, Field, Notice, PageTitle, primaryButton, secondaryButton } from '../components/FormBits'
import { api } from '../services/api'
import { errorMessage } from '../services/errors'
import { useAuth } from '../contexts/AuthContext'
import type { TimetableItem } from './FacultyDashboardPage'

type LectureSession = { id: string; timetable_entry_id: string; subject_id: string; subject_name: string; division_id: string; division_name: string; scheduled_at: string; started_at: string | null; ended_at: string | null; status: string; topic: string | null }
type AttendanceStudent = { student_id: string; student_name: string; enrollment_number: string; roll_number: string; profile_photo_url: string | null; recognition_status: string; status: string }
type Attendance = { lecture_session_id: string; status: string; total_enrolled: number; total_present: number; total_absent: number | null; attendance_percentage: number | null; present_students: AttendanceStudent[]; absent_students: AttendanceStudent[]; students: AttendanceStudent[] }

function secondsRemaining(startedAt: string | null, now: number) {
  if (!startedAt) return 300
  return Math.max(0, Math.ceil((Date.parse(startedAt) + 5 * 60_000 - now) / 1000))
}

function localDateString() {
  const today = new Date()
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
}

export default function ClassroomPage() {
  const { entryId } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const base = user?.role === 'hod' ? '/hod' : '/faculty'
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const finalizedAutomatically = useRef('')
  const [entry, setEntry] = useState<TimetableItem | null>(null)
  const [session, setSession] = useState<LectureSession | null>(null)
  const [attendance, setAttendance] = useState<Attendance | null>(null)
  const [topic, setTopic] = useState('')
  const [now, setNow] = useState(Date.now())
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [cameraError, setCameraError] = useState('')
  const seconds = secondsRemaining(session?.started_at ?? null, now)
  const cameraActive = !!session && ['attendance_collection', 'attendance_finalized', 'engagement_monitoring'].includes(session.status)

  const refreshSession = useCallback(async (id: string) => {
    const { data } = await api.get<{ session: LectureSession; attendance: Attendance }>(`/faculty/lectures/${id}`)
    setSession(data.session); setAttendance(data.attendance)
  }, [])

  useEffect(() => {
    let alive = true
    async function load() {
      setLoading(true); setError('')
      try {
        const timetable = await api.get<TimetableItem[]>('/faculty/timetable')
        const selected = timetable.data.find((item) => item.id === entryId)
        if (!selected) throw new Error('Assigned timetable entry not found.')
        if (!alive) return
        setEntry(selected)
        const today = localDateString()
        try {
          const existing = await api.get<{ session: LectureSession; attendance: Attendance }>(`/faculty/timetable/${selected.id}/session`, { params: { scheduled_date: today } })
          if (alive) { setSession(existing.data.session); setAttendance(existing.data.attendance) }
        } catch (reason) {
          if (!(reason && typeof reason === 'object' && 'response' in reason && (reason as { response?: { status?: number } }).response?.status === 404)) throw reason
        }
      } catch (reason) { if (alive) setError(errorMessage(reason)) }
      finally { if (alive) setLoading(false) }
    }
    void load()
    return () => { alive = false }
  }, [entryId])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!session?.id) return
    const poll = window.setInterval(() => { void refreshSession(session.id).catch((reason) => setError(errorMessage(reason))) }, 5000)
    return () => window.clearInterval(poll)
  }, [session?.id, refreshSession])

  useEffect(() => {
    if (!cameraActive) return
    let alive = true
    if (!navigator.mediaDevices?.getUserMedia) { setCameraError('This browser does not provide camera access. You can still use manual attendance.'); return }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false }).then((stream) => {
      if (!alive) { stream.getTracks().forEach((track) => track.stop()); return }
      streamRef.current = stream
      if (videoRef.current) videoRef.current.srcObject = stream
      setCameraError('')
    }).catch(() => setCameraError('Camera access was unavailable. Manual attendance is still available.'))
    return () => {
      alive = false
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
  }, [cameraActive, session?.id])

  const startable = !!entry && entry.day_of_week === (new Date().getDay() + 6) % 7 && (() => {
    const current = new Date()
    const nowMinutes = current.getHours() * 60 + current.getMinutes()
    const start = entry.starts_at.slice(0, 5).split(':').map(Number)
    const end = entry.ends_at.slice(0, 5).split(':').map(Number)
    return nowMinutes >= start[0] * 60 + start[1] - 15 && nowMinutes <= end[0] * 60 + end[1]
  })()

  async function startLecture(event: FormEvent) {
    event.preventDefault(); if (!entry) return
    setBusy(true); setError(''); setNotice('')
    try {
      const { data } = await api.post<LectureSession>('/faculty/lectures', { timetable_entry_id: entry.id, scheduled_date: localDateString(), topic: topic || null })
      setSession(data); setTopic(''); await refreshSession(data.id)
    } catch (reason) { setError(errorMessage(reason)) } finally { setBusy(false) }
  }

  async function markAttendance(studentId: string, status: 'present' | 'absent') {
    if (!session) return
    setError('')
    try { const { data } = await api.put<Attendance>(`/faculty/lectures/${session.id}/attendance/${studentId}`, { status }); setAttendance(data) }
    catch (reason) { setError(errorMessage(reason)) }
  }

  const finalizeAttendance = useCallback(async (automatic = false) => {
    if (!session) return
    setBusy(true); setError('')
    try {
      const { data } = await api.post<Attendance>(`/faculty/lectures/${session.id}/finalize-attendance`)
      setAttendance(data)
      const monitoring = await api.post<LectureSession>(`/faculty/lectures/${session.id}/start-engagement`)
      setSession(monitoring.data)
      setNotice(automatic ? 'Attendance window closed. Attendance is finalized; engagement phase is open.' : 'Attendance finalized. The engagement phase is open.')
    } catch (reason) { setError(errorMessage(reason)) } finally { setBusy(false) }
  }, [session])

  useEffect(() => {
    if (session?.status === 'attendance_collection' && seconds === 0 && finalizedAutomatically.current !== session.id) {
      finalizedAutomatically.current = session.id
      void finalizeAttendance(true)
    }
  }, [session?.id, session?.status, seconds, finalizeAttendance])

  async function endLecture() {
    if (!session || !window.confirm('End this lecture now?')) return
    setBusy(true); setError('')
    try {
      const { data } = await api.post<{ session: LectureSession; report: unknown; message?: string }>(`/faculty/lectures/${session.id}/end`)
      if (data.report) navigate(`${base}/reports/${session.id}`, { replace: true })
      else { setSession(data.session); setNotice(data.message ?? 'Lecture ended.'); navigate(`${base}/history`) }
    } catch (reason) { setError(errorMessage(reason)) } finally { setBusy(false) }
  }

  const terminal = session && ['report_generated', 'completed', 'interrupted'].includes(session.status)
  return <>
    <PageTitle title="Live classroom" detail="The selected timetable entry is tied to your account and assigned division." action={<button className={secondaryButton} onClick={() => navigate(`${base}/timetable`)}>Back to timetable</button>} />
    {error && <div className="mb-4"><Notice tone="error">{error}</Notice></div>}{notice && <div className="mb-4"><Notice tone="success">{notice}</Notice></div>}
    {loading ? <Card><p className="text-sm text-[#71827c]">Loading lecture…</p></Card> : entry && <>
      <div className="mb-5 grid gap-4 md:grid-cols-3"><Card><p className="text-xs uppercase tracking-wide text-[#84928b]">Division</p><p className="mt-2 font-semibold">{entry.division_name}</p></Card><Card><p className="text-xs uppercase tracking-wide text-[#84928b]">Subject</p><p className="mt-2 font-semibold">{entry.subject_name}</p></Card><Card><p className="text-xs uppercase tracking-wide text-[#84928b]">Lecture status</p><p className="mt-2 font-semibold capitalize">{session?.status.replaceAll('_', ' ') ?? 'Scheduled'}</p></Card></div>
      {!session && <Card className="mb-5"><h2 className="font-semibold">Start this lecture</h2><p className="mt-2 text-sm text-[#71827c]">Scheduled {['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'][entry.day_of_week]} · {entry.starts_at.slice(0,5)}–{entry.ends_at.slice(0,5)} · {entry.academic_year}</p><form onSubmit={startLecture} className="mt-4 flex flex-wrap items-end gap-3"><Field label="Lecture topic (optional)" value={topic} onChange={(event) => setTopic(event.target.value)} className="min-w-64 flex-1" /><button className={primaryButton} disabled={!startable || busy}>{busy ? 'Starting…' : 'Start attendance phase'}</button></form>{!startable && <p className="mt-3 text-sm text-[#7c8983]">This lecture can be started on its scheduled weekday, from 15 minutes before its start until the scheduled end.</p>}</Card>}
      {session && <div className="grid items-start gap-5 xl:grid-cols-[1.05fr_.95fr]">
        <div className="space-y-5"><Card><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Classroom camera</h2><p className="mt-1 text-sm text-[#77857e]">Camera preview runs locally in your browser.</p></div>{session.status === 'attendance_collection' && <div className="rounded-xl bg-[#eef3ef] px-4 py-2 text-center"><p className="text-[10px] uppercase tracking-wide text-[#71827c]">Attendance window</p><p className="font-mono text-xl font-semibold tabular-nums">{String(Math.floor(seconds / 60)).padStart(2,'0')}:{String(seconds % 60).padStart(2,'0')}</p></div>}</div><div className="mt-4 overflow-hidden rounded-xl bg-[#182522]">{cameraActive ? <video ref={videoRef} autoPlay muted playsInline className="aspect-video w-full object-cover" /> : <div className="grid aspect-video place-items-center text-sm text-[#cad4cf]">Camera is stopped.</div>}</div>{cameraError && <div className="mt-3"><Notice tone="error">{cameraError}</Notice></div>}<div className="mt-3"><Notice>Automatic face recognition is not active yet. Use the manual attendance controls. No camera frames are sent to the server in this phase.</Notice></div></Card>
          <Card><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Attendance</h2><p className="mt-1 text-sm text-[#77857e]">{attendance?.total_present ?? 0} present · {attendance?.total_absent ?? '—'} absent · {attendance?.total_enrolled ?? 0} enrolled</p></div>{session.status === 'attendance_collection' && <button className={primaryButton} disabled={seconds > 0 || busy} onClick={() => void finalizeAttendance(false)}>{seconds > 0 ? `Finalize in ${Math.ceil(seconds / 60)} min` : 'Finalize attendance'}</button>}</div>{attendance && <div className="mt-4 space-y-2">{attendance.students.map((student) => <div key={student.student_id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e9ede9] px-3 py-2.5"><div className="flex items-center gap-3">{student.profile_photo_url ? <img src={student.profile_photo_url} className="size-9 rounded-full object-cover" alt="" /> : <div className="grid size-9 place-items-center rounded-full bg-[#edf2ee] text-xs font-semibold text-[#547267]">{student.student_name.slice(0,1)}</div>}<div><p className="text-sm font-medium">{student.student_name}</p><p className="text-xs text-[#84918b]">Roll {student.roll_number} · {student.enrollment_number}</p></div></div><div className="flex items-center gap-2"><span className="text-xs capitalize text-[#75837d]">{student.status.replaceAll('_', ' ')}</span>{!terminal && session.status !== 'scheduled' && <><button className="rounded-md bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-800" onClick={() => void markAttendance(student.student_id, 'present')}>Present</button><button className="rounded-md bg-stone-100 px-2.5 py-1.5 text-xs font-medium text-stone-700" onClick={() => void markAttendance(student.student_id, 'absent')}>Absent</button></>}</div></div>)}</div>}</Card>
        </div>
        <div className="space-y-5"><Card><h2 className="font-semibold">Engagement phase</h2><p className="mt-2 text-sm leading-6 text-[#71827c]">After attendance is finalized, the session enters the engagement phase. The AI observation pipeline is not integrated yet, so this report will show insufficient evidence instead of estimated scores.</p>{session.status === 'engagement_monitoring' && <div className="mt-4"><Notice>Engagement model not available — no observations have been recorded.</Notice></div>}</Card><Card><h2 className="font-semibold">End lecture</h2><p className="mt-2 text-sm leading-6 text-[#71827c]">Ending during the attendance phase marks the session interrupted and does not infer absent students. Ending during the engagement phase finalizes its available records.</p><button className="mt-4 rounded-lg bg-[#8a3d32] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#76352c] disabled:opacity-50" disabled={busy || !!terminal} onClick={() => void endLecture()}>{busy ? 'Saving…' : terminal ? 'Lecture ended' : 'End lecture'}</button></Card></div>
      </div>}
    </>}
  </>
}
