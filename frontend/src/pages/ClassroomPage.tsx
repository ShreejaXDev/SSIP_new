import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Camera, CheckCircle2, Clock, Radio, Users } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Card, Field, Notice, primaryButton, secondaryButton } from '../components/FormBits'
import { ConfirmationDialog, DashboardSkeleton, PageHeader, StatusBadge, statusToneFor } from '../components/ui'
import { useAuth } from '../contexts/AuthContext'
import { api } from '../services/api'
import { errorMessage } from '../services/errors'
import { queryKeys } from '../services/queries'
import { useTimetable } from './FacultyDashboardPage'

type LectureSession = {
  id: string
  timetable_entry_id: string
  subject_id: string
  subject_name: string
  division_id: string
  division_name: string
  scheduled_at: string
  started_at: string | null
  ended_at: string | null
  status: string
  topic: string | null
}
type AttendanceStudent = {
  student_id: string
  student_name: string
  enrollment_number: string
  roll_number: string
  profile_photo_url: string | null
  recognition_status: string
  status: string
}
type Attendance = {
  lecture_session_id: string
  status: string
  total_enrolled: number
  total_present: number
  total_absent: number | null
  attendance_percentage: number | null
  present_students: AttendanceStudent[]
  absent_students: AttendanceStudent[]
  students: AttendanceStudent[]
}

function secondsRemaining(startedAt: string | null, now: number) {
  if (!startedAt) return 300
  return Math.max(0, Math.ceil((Date.parse(startedAt) + 5 * 60_000 - now) / 1000))
}

function localDateString() {
  const today = new Date()
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
}

function AttendanceCountdown({
  startedAt,
  onExpire,
  onReadyChange,
}: {
  startedAt: string | null
  onExpire: () => void
  onReadyChange: (ready: boolean) => void
}) {
  const [now, setNow] = useState(() => Date.now())
  const seconds = secondsRemaining(startedAt, now)
  const expiredRef = useRef(false)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    onReadyChange(seconds === 0)
    if (seconds === 0 && !expiredRef.current) {
      expiredRef.current = true
      onExpire()
    }
  }, [seconds, onExpire, onReadyChange])

  return (
    <div className="flex items-center gap-2 rounded-xl border border-[#F8C8D1] bg-[#FDF2F4] px-3.5 py-2 text-[#800020]">
      <Clock className="size-4" />
      <span className="font-mono text-lg font-extrabold tabular-nums">
        {String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}
      </span>
    </div>
  )
}

export default function ClassroomPage() {
  const { entryId } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const base = user?.role === 'hod' ? '/hod' : '/faculty'
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const finalizedAutomatically = useRef('')

  const { items: timetableItems, loading: timetableLoading, error: timetableError } = useTimetable()
  const entry = useMemo(() => timetableItems.find((item) => item.id === entryId) ?? null, [timetableItems, entryId])

  const [session, setSession] = useState<LectureSession | null>(null)
  const [attendance, setAttendance] = useState<Attendance | null>(null)
  const [topic, setTopic] = useState('')
  const [canFinalize, setCanFinalize] = useState(false)
  const [sessionLoading, setSessionLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [cameraError, setCameraError] = useState('')
  const [confirmEndOpen, setConfirmEndOpen] = useState(false)

  const cameraActive =
    !!session && ['attendance_collection', 'attendance_finalized', 'engagement_monitoring'].includes(session.status)
  const terminal = !!session && ['report_generated', 'completed', 'interrupted'].includes(session.status)
  const loading = timetableLoading || sessionLoading

  const refreshSession = useCallback(async (id: string) => {
    const { data } = await api.get<{ session: LectureSession; attendance: Attendance }>(`/faculty/lectures/${id}`)
    setSession(data.session)
    setAttendance(data.attendance)
  }, [])

  const invalidateSummaries = useCallback(() => {
    void Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.facultyDashboard }),
      queryClient.invalidateQueries({ queryKey: queryKeys.hodDashboard }),
      queryClient.invalidateQueries({ queryKey: ['faculty', 'history'] }),
      queryClient.invalidateQueries({ queryKey: queryKeys.facultyReports }),
      queryClient.invalidateQueries({ queryKey: queryKeys.adminDashboard }),
    ])
  }, [queryClient])

  useEffect(() => {
    if (timetableLoading) return
    if (!entry) {
      setSessionLoading(false)
      if (!timetableError) setError('Assigned timetable entry not found.')
      return
    }
    let alive = true
    setSessionLoading(true)
    setError('')
    const today = localDateString()
    api
      .get<{ session: LectureSession; attendance: Attendance }>(`/faculty/timetable/${entry.id}/session`, {
        params: { scheduled_date: today },
      })
      .then((existing) => {
        if (alive) {
          setSession(existing.data.session)
          setAttendance(existing.data.attendance)
        }
      })
      .catch((reason) => {
        if (
          alive &&
          !(
            reason &&
            typeof reason === 'object' &&
            'response' in reason &&
            (reason as { response?: { status?: number } }).response?.status === 404
          )
        ) {
          setError(errorMessage(reason))
        }
      })
      .finally(() => {
        if (alive) setSessionLoading(false)
      })
    return () => {
      alive = false
    }
  }, [entry, timetableLoading, timetableError])

  useEffect(() => {
    if (!session?.id || terminal) return
    const poll = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return
      void refreshSession(session.id).catch((reason) => setError(errorMessage(reason)))
    }, 5000)
    return () => window.clearInterval(poll)
  }, [session?.id, terminal, refreshSession])

  useEffect(() => {
    if (!cameraActive) return
    let alive = true
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('This browser does not provide camera access. You can still use manual attendance.')
      return
    }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'user' }, audio: false })
      .then((stream) => {
        if (!alive) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }
        streamRef.current = stream
        if (videoRef.current) videoRef.current.srcObject = stream
        setCameraError('')
      })
      .catch(() => setCameraError('Camera access was unavailable. Manual attendance is still available.'))
    return () => {
      alive = false
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
  }, [cameraActive, session?.id])

  const startable =
    !!entry &&
    entry.day_of_week === (new Date().getDay() + 6) % 7 &&
    (() => {
      const current = new Date()
      const nowMinutes = current.getHours() * 60 + current.getMinutes()
      const start = entry.starts_at.slice(0, 5).split(':').map(Number)
      const end = entry.ends_at.slice(0, 5).split(':').map(Number)
      return nowMinutes >= start[0] * 60 + start[1] - 15 && nowMinutes <= end[0] * 60 + end[1]
    })()

  async function startLecture(event: FormEvent) {
    event.preventDefault()
    if (!entry) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const { data } = await api.post<LectureSession>('/faculty/lectures', {
        timetable_entry_id: entry.id,
        scheduled_date: localDateString(),
        topic: topic || null,
      })
      setSession(data)
      setTopic('')
      await refreshSession(data.id)
      invalidateSummaries()
    } catch (reason) {
      setError(errorMessage(reason))
    } finally {
      setBusy(false)
    }
  }

  async function markAttendance(studentId: string, status: 'present' | 'absent') {
    if (!session) return
    setError('')
    try {
      const { data } = await api.put<Attendance>(`/faculty/lectures/${session.id}/attendance/${studentId}`, { status })
      setAttendance(data)
    } catch (reason) {
      setError(errorMessage(reason))
    }
  }

  const finalizeAttendance = useCallback(
    async (automatic = false) => {
      if (!session) return
      setBusy(true)
      setError('')
      try {
        const { data } = await api.post<Attendance>(`/faculty/lectures/${session.id}/finalize-attendance`)
        setAttendance(data)
        const monitoring = await api.post<LectureSession>(`/faculty/lectures/${session.id}/start-engagement`)
        setSession(monitoring.data)
        invalidateSummaries()
        setNotice(
          automatic
            ? 'Attendance window closed. Attendance is finalized; engagement phase is open.'
            : 'Attendance finalized. The engagement phase is open.',
        )
      } catch (reason) {
        setError(errorMessage(reason))
      } finally {
        setBusy(false)
      }
    },
    [session, invalidateSummaries],
  )

  const handleTimerExpire = useCallback(() => {
    if (session?.status === 'attendance_collection' && finalizedAutomatically.current !== session.id) {
      finalizedAutomatically.current = session.id
      void finalizeAttendance(true)
    }
  }, [session?.id, session?.status, finalizeAttendance])

  async function endLecture() {
    if (!session) return
    setBusy(true)
    setError('')
    try {
      const { data } = await api.post<{ session: LectureSession; report: unknown; message?: string }>(
        `/faculty/lectures/${session.id}/end`,
      )
      setConfirmEndOpen(false)
      invalidateSummaries()
      void queryClient.invalidateQueries({ queryKey: queryKeys.lectureReport(session.id) })
      if (data.report) navigate(`${base}/reports/${session.id}`, { replace: true })
      else {
        setSession(data.session)
        setNotice(data.message ?? 'Lecture ended.')
        navigate(`${base}/history`)
      }
    } catch (reason) {
      setError(errorMessage(reason))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Live Classroom Session"
        eyebrowIcon={Radio}
        title={entry ? `${entry.subject_name} · Div ${entry.division_name}` : 'Live Classroom'}
        detail="Manage the 5-minute attendance window, live camera preview, and manual attendance verification."
        actions={
          <button type="button" className={secondaryButton} onClick={() => navigate(`${base}/timetable`)}>
            <ArrowLeft className="size-4" />
            Back to Timetable
          </button>
        }
      />

      {error || timetableError ? <Notice tone="error">{error || timetableError}</Notice> : null}
      {notice && <Notice tone="success">{notice}</Notice>}

      {loading ? (
        <DashboardSkeleton cards={3} charts={0} />
      ) : (
        entry && (
          <>
            <div className="grid gap-4 md:grid-cols-3">
              <Card>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Division</p>
                <p className="mt-1.5 text-lg font-bold text-[#1E293B]">Division {entry.division_name}</p>
                <p className="mt-0.5 text-xs text-[#64748B]">{entry.academic_year}</p>
              </Card>
              <Card>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Subject</p>
                <p className="mt-1.5 text-lg font-bold text-[#1E293B]">{entry.subject_name}</p>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  {entry.starts_at.slice(0, 5)} – {entry.ends_at.slice(0, 5)}
                  {entry.room ? ` · Room ${entry.room}` : ''}
                </p>
              </Card>
              <Card>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Session Status</p>
                <div className="mt-2">
                  <StatusBadge tone={statusToneFor(session?.status ?? 'scheduled')} dot>
                    {(session?.status ?? 'scheduled').replaceAll('_', ' ')}
                  </StatusBadge>
                </div>
              </Card>
            </div>

            {!session && (
              <Card>
                <h2 className="text-base font-bold text-[#1E293B]">Start Lecture Session</h2>
                <p className="mt-1 text-sm text-[#64748B]">
                  Scheduled {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][entry.day_of_week]} ·{' '}
                  {entry.starts_at.slice(0, 5)}–{entry.ends_at.slice(0, 5)}
                </p>
                <form onSubmit={startLecture} className="mt-4 flex flex-wrap items-end gap-3">
                  <Field
                    label="Lecture topic (optional)"
                    value={topic}
                    onChange={(event) => setTopic(event.target.value)}
                    placeholder="e.g., Normalization & Functional Dependencies"
                    className="min-w-64 flex-1"
                  />
                  <button className={primaryButton} disabled={!startable || busy}>
                    {busy ? 'Starting…' : 'Start Attendance Phase'}
                  </button>
                </form>
                {!startable && (
                  <p className="mt-3 text-xs text-[#64748B]">
                    This lecture can be started on its scheduled weekday, from 15 minutes before its start until the scheduled end.
                  </p>
                )}
              </Card>
            )}

            {session && (
              <div className="grid items-start gap-5 xl:grid-cols-[1.05fr_.95fr]">
                <div className="space-y-5">
                  <Card>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="rounded-xl border border-[#F8C8D1] bg-[#FDF2F4] p-2 text-[#800020]">
                          <Camera className="size-4" />
                        </div>
                        <div>
                          <h2 className="text-base font-bold text-[#1E293B]">Classroom Camera Preview</h2>
                          <p className="text-xs text-[#64748B]">Runs locally in your browser</p>
                        </div>
                      </div>
                      {session.status === 'attendance_collection' && (
                        <AttendanceCountdown
                          startedAt={session.started_at}
                          onExpire={handleTimerExpire}
                          onReadyChange={setCanFinalize}
                        />
                      )}
                    </div>

                    <div className="mt-4 overflow-hidden rounded-xl bg-slate-900">
                      {cameraActive ? (
                        <video ref={videoRef} autoPlay muted playsInline className="aspect-video w-full object-cover" />
                      ) : (
                        <div className="grid aspect-video place-items-center text-sm text-slate-300">
                          Camera preview stopped.
                        </div>
                      )}
                    </div>
                    {cameraError && (
                      <div className="mt-3">
                        <Notice tone="error">{cameraError}</Notice>
                      </div>
                    )}
                    <div className="mt-3">
                      <Notice>
                        Automatic face recognition is not active yet. Use the manual attendance controls below. No camera
                        frames are sent to the server.
                      </Notice>
                    </div>
                  </Card>

                  <Card>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
                      <div className="flex items-center gap-2.5">
                        <div className="rounded-xl border border-[#F8C8D1] bg-[#FDF2F4] p-2 text-[#800020]">
                          <Users className="size-4" />
                        </div>
                        <div>
                          <h2 className="text-base font-bold text-[#1E293B]">Attendance Roster</h2>
                          <p className="text-xs text-[#64748B]">
                            {attendance?.total_present ?? 0} present · {attendance?.total_absent ?? '—'} absent ·{' '}
                            {attendance?.total_enrolled ?? 0} enrolled
                          </p>
                        </div>
                      </div>
                      {session.status === 'attendance_collection' && (
                        <button
                          type="button"
                          className={primaryButton}
                          disabled={!canFinalize || busy}
                          onClick={() => void finalizeAttendance(false)}
                        >
                          <CheckCircle2 className="size-4" />
                          {canFinalize ? 'Finalize Attendance' : 'Finalizes after 5m'}
                        </button>
                      )}
                    </div>

                    {attendance && (
                      <div className="mt-4 space-y-2">
                        {attendance.students.map((student) => (
                          <div
                            key={student.student_id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#FAF9F6] px-3.5 py-2.5"
                          >
                            <div className="flex items-center gap-3">
                              {student.profile_photo_url ? (
                                <img
                                  src={student.profile_photo_url}
                                  className="size-9 rounded-full object-cover"
                                  alt=""
                                />
                              ) : (
                                <div className="grid size-9 place-items-center rounded-full bg-[#FDF2F4] text-xs font-bold text-[#800020] border border-[#F8C8D1]">
                                  {student.student_name.slice(0, 1)}
                                </div>
                              )}
                              <div>
                                <p className="text-sm font-semibold text-[#1E293B]">{student.student_name}</p>
                                <p className="text-xs text-[#64748B]">
                                  Roll {student.roll_number} · {student.enrollment_number}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <StatusBadge tone={statusToneFor(student.status)}>
                                {student.status.replaceAll('_', ' ')}
                              </StatusBadge>
                              {!terminal && session.status !== 'scheduled' && (
                                <>
                                  <button
                                    type="button"
                                    className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                                    onClick={() => void markAttendance(student.student_id, 'present')}
                                  >
                                    Present
                                  </button>
                                  <button
                                    type="button"
                                    className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-semibold text-[#475569] hover:bg-slate-100 cursor-pointer"
                                    onClick={() => void markAttendance(student.student_id, 'absent')}
                                  >
                                    Absent
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>
                </div>

                <div className="space-y-5">
                  <Card>
                    <h2 className="text-base font-bold text-[#1E293B]">Engagement Monitoring Phase</h2>
                    <p className="mt-2 text-sm leading-6 text-[#64748B]">
                      After attendance is finalized, the session enters the engagement phase. When no AI observations are
                      recorded, the generated report honestly marks engagement as insufficient evidence.
                    </p>
                    {session.status === 'engagement_monitoring' && (
                      <div className="mt-4">
                        <Notice>Engagement pipeline not active — no observations recorded yet.</Notice>
                      </div>
                    )}
                  </Card>

                  <Card>
                    <h2 className="text-base font-bold text-[#1E293B]">End Lecture</h2>
                    <p className="mt-2 text-sm leading-6 text-[#64748B]">
                      Ending during attendance collection marks the session interrupted. Ending during engagement
                      monitoring generates the final lecture report.
                    </p>
                    <button
                      type="button"
                      className="mt-4 rounded-xl bg-rose-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-800 disabled:opacity-50 cursor-pointer"
                      disabled={busy || !!terminal}
                      onClick={() => setConfirmEndOpen(true)}
                    >
                      {busy ? 'Saving…' : terminal ? 'Lecture Ended' : 'End Lecture'}
                    </button>
                  </Card>
                </div>
              </div>
            )}
          </>
        )
      )}

      <ConfirmationDialog
        open={confirmEndOpen}
        onClose={() => setConfirmEndOpen(false)}
        onConfirm={() => void endLecture()}
        busy={busy}
        title="End Lecture Session"
        message="Are you sure you want to end this lecture now? Any finalized attendance records will be saved to the lecture report."
        confirmLabel="End Lecture"
        tone="danger"
      />
    </div>
  )
}
