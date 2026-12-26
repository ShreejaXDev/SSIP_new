import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Card, Field, Notice, PageTitle, primaryButton, secondaryButton } from '../components/FormBits'
import { api } from '../services/api'
import { errorMessage } from '../services/errors'
<<<<<<< Updated upstream
import { useAuth } from '../contexts/AuthContext'
import type { TimetableItem } from './FacultyDashboardPage'
=======
import { ClientFaceTracker } from '../lib/faceTracker'
import { queryKeys } from '../services/queries'
import { useSessionPolicy, useTimetable } from './FacultyDashboardPage'
>>>>>>> Stashed changes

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
<<<<<<< Updated upstream
=======
  const overlayRef = useRef<HTMLCanvasElement>(null)
  const captureCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const trackerRef = useRef<ClientFaceTracker | null>(null)
>>>>>>> Stashed changes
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

<<<<<<< Updated upstream
  const startable = !!entry && entry.day_of_week === (new Date().getDay() + 6) % 7 && (() => {
    const current = new Date()
    const nowMinutes = current.getHours() * 60 + current.getMinutes()
    const start = entry.starts_at.slice(0, 5).split(':').map(Number)
    const end = entry.ends_at.slice(0, 5).split(':').map(Number)
    return nowMinutes >= start[0] * 60 + start[1] - 15 && nowMinutes <= end[0] * 60 + end[1]
  })()
=======
  // Lazily create the client-side face tracker
  if (!trackerRef.current && typeof document !== 'undefined') {
    trackerRef.current = new ClientFaceTracker()
  }

  // Real-time 60fps overlay loop tracking recognized face boxes on the live video feed
  useEffect(() => {
    const tracker = trackerRef.current
    if (!isTestingSession || !cameraActive || !cameraConnected || !tracker) {
      tracker?.clear()
      const canvas = overlayRef.current
      const ctx = canvas?.getContext('2d')
      if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height)
      return
    }

    let rafId = 0
    const render = () => {
      const video = videoRef.current
      const canvas = overlayRef.current
      if (video && canvas && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
        const now = performance.now()
        const cw = canvas.clientWidth
        const ch = canvas.clientHeight
        const dpr = Math.min(window.devicePixelRatio || 1, 2)
        const targetW = Math.max(1, Math.round(cw * dpr))
        const targetH = Math.max(1, Math.round(ch * dpr))
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW
          canvas.height = targetH
        }
        const ctx = canvas.getContext('2d')
        const gray = tracker.captureFrame(video, now, true)
        if (ctx && gray && cw > 0 && ch > 0) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
          ctx.clearRect(0, 0, cw, ch)

          // Match CSS object-cover projection exactly for any webcam aspect ratio
          const scale = Math.max(cw / video.videoWidth, ch / video.videoHeight)
          const renderedW = video.videoWidth * scale
          const renderedH = video.videoHeight * scale
          const offsetX = (cw - renderedW) / 2
          const offsetY = (ch - renderedH) / 2

          const tracks = tracker.step(gray, now)
          for (const tr of tracks) {
            const bw = tr.box.w * renderedW
            const bh = tr.box.h * renderedH
            const bx = offsetX + (tr.box.cx - tr.box.w / 2) * renderedW
            const by = offsetY + (tr.box.cy - tr.box.h / 2) * renderedH

            const isMatched = tr.status === 'matched' || tr.status === 'recognized'
            const isUncertain = tr.status === 'uncertain' || tr.status === 'uncertain_manual_verification'
            const stroke = isMatched ? '#10B981' : isUncertain ? '#F59E0B' : '#F43F5E'

            ctx.strokeStyle = stroke
            ctx.lineWidth = 2.5
            ctx.beginPath()
            ctx.roundRect(bx, by, bw, bh, 6)
            ctx.stroke()

            const tag =
              isMatched && tr.confidence != null
                ? `${tr.label} (${Math.round(tr.confidence * 100)}%)`
                : tr.label
            ctx.font = '600 12px Inter, system-ui, sans-serif'
            const textWidth = ctx.measureText(tag).width
            const pillW = textWidth + 14
            const pillH = 22
            const pillX = Math.max(4, Math.min(cw - pillW - 4, bx))
            const pillY = by >= pillH + 6 ? by - pillH - 4 : Math.max(4, by + 4)

            ctx.fillStyle = stroke
            ctx.beginPath()
            ctx.roundRect(pillX, pillY, pillW, pillH, 5)
            ctx.fill()
            ctx.fillStyle = '#FFFFFF'
            ctx.fillText(tag, pillX + 7, pillY + 15)
          }
        }
      }
      rafId = window.requestAnimationFrame(render)
    }
    rafId = window.requestAnimationFrame(render)
    return () => {
      window.cancelAnimationFrame(rafId)
      tracker.clear()
    }
  }, [isTestingSession, cameraActive, cameraConnected])

  const startableInSlot =
    !!entry &&
    entry.day_of_week === (new Date().getDay() + 6) % 7 &&
    (() => {
      const current = new Date()
      const nowMinutes = current.getHours() * 60 + current.getMinutes()
      const start = entry.starts_at.slice(0, 5).split(':').map(Number)
      const end = entry.ends_at.slice(0, 5).split(':').map(Number)
      return nowMinutes >= start[0] * 60 + start[1] - 15 && nowMinutes <= end[0] * 60 + end[1]
    })()

  const canStart = !!entry && (policy.testing_mode || startableInSlot)

  const analyzeTestingFrame = useCallback(async () => {
    if (!session || session.session_type !== 'testing' || terminal) return
    if (!videoRef.current || videoRef.current.readyState < 2 || analyzingRef.current) return
    analyzingRef.current = true
    setScanningFaces(true)
    try {
      const video = videoRef.current
      if (!captureCanvasRef.current) {
        captureCanvasRef.current = document.createElement('canvas')
      }
      const canvas = captureCanvasRef.current
      const w = Math.min(480, video.videoWidth || 480)
      const h = Math.round(((video.videoHeight || 360) / (video.videoWidth || 480)) * w)
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      const tracker = trackerRef.current
      const sentTimestamp = performance.now()
      const sentGray = tracker ? tracker.captureFrame(video, sentTimestamp, true) : null
      ctx.drawImage(video, 0, 0, w, h)
      const image = canvas.toDataURL('image/jpeg', 0.78)
      const { data } = await api.post<FrameAnalysisResponse>(`/faculty/lectures/${session.id}/analyze-frame`, {
        image,
      })
      if (tracker && videoRef.current) {
        const now = performance.now()
        const currentGray = tracker.captureFrame(videoRef.current, now, true)
        tracker.syncFromServer(
          sentGray,
          currentGray,
          data.frame_width || w,
          data.frame_height || h,
          data.detections.map((det, idx) => ({
            key: det.student?.student_id ?? `${det.status}-${idx}`,
            label: det.label,
            status: det.status,
            confidence: det.confidence,
            bbox: det.bbox,
          })),
          now,
        )
      }
      setLastAnalysis(data)
      setTestingSummary(data.testing_summary)
      setError('')
    } catch (reason) {
      setError(errorMessage(reason))
    } finally {
      analyzingRef.current = false
      setScanningFaces(false)
    }
  }, [session, terminal])

  useEffect(() => {
    if (!isTestingSession || !cameraActive || !cameraConnected || !autoAnalyze || terminal) return
    let active = true
    let timerId = 0
    const loop = async () => {
      if (!active) return
      if (document.visibilityState === 'visible') {
        await analyzeTestingFrame()
      }
      if (active) {
        timerId = window.setTimeout(() => void loop(), 220)
      }
    }
    void loop()
    return () => {
      active = false
      window.clearTimeout(timerId)
    }
  }, [isTestingSession, cameraActive, cameraConnected, autoAnalyze, terminal, analyzeTestingFrame])

  const analyzeScheduledEngagementFrame = useCallback(async () => {
    if (!session || session.session_type === 'testing' || session.status !== 'engagement_monitoring' || terminal) return
    if (!videoRef.current || videoRef.current.readyState < 2 || analyzingRef.current) return
    analyzingRef.current = true
    try {
      const video = videoRef.current
      const canvas = document.createElement('canvas')
      const w = Math.min(640, video.videoWidth || 640)
      const h = Math.round(((video.videoHeight || 480) / (video.videoWidth || 640)) * w)
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.drawImage(video, 0, 0, w, h)
      const image = canvas.toDataURL('image/jpeg', 0.88)
      const { data } = await api.post<EngagementAnalysisResponse>(`/faculty/lectures/${session.id}/analyze-engagement`, {
        image,
      })
      setEngagementAnalysis(data)
    } catch (reason) {
      setError(errorMessage(reason))
    } finally {
      analyzingRef.current = false
    }
  }, [session, terminal])

  useEffect(() => {
    if (isTestingSession || session?.status !== 'engagement_monitoring' || !cameraActive || !cameraConnected || terminal) return
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return
      void analyzeScheduledEngagementFrame()
    }, 2000)
    return () => window.clearInterval(timer)
  }, [isTestingSession, session?.status, cameraActive, cameraConnected, terminal, analyzeScheduledEngagementFrame])
>>>>>>> Stashed changes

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

<<<<<<< Updated upstream
  const terminal = session && ['report_generated', 'completed', 'interrupted'].includes(session.status)
  return <>
    <PageTitle title="Live classroom" detail="The selected timetable entry is tied to your account and assigned division." action={<button className={secondaryButton} onClick={() => navigate(`${base}/timetable`)}>Back to timetable</button>} />
    {error && <div className="mb-4"><Notice tone="error">{error}</Notice></div>}{notice && <div className="mb-4"><Notice tone="success">{notice}</Notice></div>}
    {loading ? <Card><p className="text-sm text-[#64748B]">Loading lecture…</p></Card> : entry && <>
      <div className="mb-5 grid gap-4 md:grid-cols-3"><Card><p className="text-xs uppercase tracking-wide text-[#64748B]">Division</p><p className="mt-2 font-semibold">{entry.division_name}</p></Card><Card><p className="text-xs uppercase tracking-wide text-[#64748B]">Subject</p><p className="mt-2 font-semibold">{entry.subject_name}</p></Card><Card><p className="text-xs uppercase tracking-wide text-[#64748B]">Lecture status</p><p className="mt-2 font-semibold capitalize">{session?.status.replaceAll('_', ' ') ?? 'Scheduled'}</p></Card></div>
      {!session && <Card className="mb-5"><h2 className="font-semibold">Start this lecture</h2><p className="mt-2 text-sm text-[#64748B]">Scheduled {['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'][entry.day_of_week]} · {entry.starts_at.slice(0,5)}–{entry.ends_at.slice(0,5)} · {entry.academic_year}</p><form onSubmit={startLecture} className="mt-4 flex flex-wrap items-end gap-3"><Field label="Lecture topic (optional)" value={topic} onChange={(event) => setTopic(event.target.value)} className="min-w-64 flex-1" /><button className={primaryButton} disabled={!startable || busy}>{busy ? 'Starting…' : 'Start attendance phase'}</button></form>{!startable && <p className="mt-3 text-sm text-[#7c8983]">This lecture can be started on its scheduled weekday, from 15 minutes before its start until the scheduled end.</p>}</Card>}
      {session && <div className="grid items-start gap-5 xl:grid-cols-[1.05fr_.95fr]">
        <div className="space-y-5"><Card><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Classroom camera</h2><p className="mt-1 text-sm text-[#77857e]">Camera preview runs locally in your browser.</p></div>{session.status === 'attendance_collection' && <div className="rounded-xl bg-[#eef3ef] px-4 py-2 text-center"><p className="text-[10px] uppercase tracking-wide text-[#64748B]">Attendance window</p><p className="font-mono text-xl font-semibold tabular-nums">{String(Math.floor(seconds / 60)).padStart(2,'0')}:{String(seconds % 60).padStart(2,'0')}</p></div>}</div><div className="mt-4 overflow-hidden rounded-xl bg-[#182522]">{cameraActive ? <video ref={videoRef} autoPlay muted playsInline className="aspect-video w-full object-cover" /> : <div className="grid aspect-video place-items-center text-sm text-[#cad4cf]">Camera is stopped.</div>}</div>{cameraError && <div className="mt-3"><Notice tone="error">{cameraError}</Notice></div>}<div className="mt-3"><Notice>Automatic face recognition is not active yet. Use the manual attendance controls. No camera frames are sent to the server in this phase.</Notice></div></Card>
          <Card><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Attendance</h2><p className="mt-1 text-sm text-[#77857e]">{attendance?.total_present ?? 0} present · {attendance?.total_absent ?? '—'} absent · {attendance?.total_enrolled ?? 0} enrolled</p></div>{session.status === 'attendance_collection' && <button className={primaryButton} disabled={seconds > 0 || busy} onClick={() => void finalizeAttendance(false)}>{seconds > 0 ? `Finalize in ${Math.ceil(seconds / 60)} min` : 'Finalize attendance'}</button>}</div>{attendance && <div className="mt-4 space-y-2">{attendance.students.map((student) => <div key={student.student_id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e9ede9] px-3 py-2.5"><div className="flex items-center gap-3">{student.profile_photo_url ? <img src={student.profile_photo_url} className="size-9 rounded-full object-cover" alt="" /> : <div className="grid size-9 place-items-center rounded-full bg-[#FDF2F4] text-xs font-semibold text-[#800020]">{student.student_name.slice(0,1)}</div>}<div><p className="text-sm font-medium">{student.student_name}</p><p className="text-xs text-[#64748B]">Roll {student.roll_number} · {student.enrollment_number}</p></div></div><div className="flex items-center gap-2"><span className="text-xs capitalize text-[#75837d]">{student.status.replaceAll('_', ' ')}</span>{!terminal && session.status !== 'scheduled' && <><button className="rounded-md bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-800" onClick={() => void markAttendance(student.student_id, 'present')}>Present</button><button className="rounded-md bg-stone-100 px-2.5 py-1.5 text-xs font-medium text-stone-700" onClick={() => void markAttendance(student.student_id, 'absent')}>Absent</button></>}</div></div>)}</div>}</Card>
        </div>
        <div className="space-y-5"><Card><h2 className="font-semibold">Engagement phase</h2><p className="mt-2 text-sm leading-6 text-[#64748B]">After attendance is finalized, the session enters the engagement phase. The AI observation pipeline is not integrated yet, so this report will show insufficient evidence instead of estimated scores.</p>{session.status === 'engagement_monitoring' && <div className="mt-4"><Notice>Engagement model not available — no observations have been recorded.</Notice></div>}</Card><Card><h2 className="font-semibold">End lecture</h2><p className="mt-2 text-sm leading-6 text-[#64748B]">Ending during the attendance phase marks the session interrupted and does not infer absent students. Ending during the engagement phase finalizes its available records.</p><button className="mt-4 rounded-lg bg-[#8a3d32] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#76352c] disabled:opacity-50" disabled={busy || !!terminal} onClick={() => void endLecture()}>{busy ? 'Saving…' : terminal ? 'Lecture ended' : 'End lecture'}</button></Card></div>
      </div>}
    </>}
  </>
=======
  const faceDetectionStatus = useMemo(() => {
    if (!cameraActive || !cameraConnected) return 'Camera paused'
    if (!lastAnalysis) return 'Waiting for frame analysis'
    if (lastAnalysis.faces_detected === 0) return 'No face detected'
    return `${lastAnalysis.faces_detected} face${lastAnalysis.faces_detected === 1 ? '' : 's'} detected`
  }, [cameraActive, cameraConnected, lastAnalysis])

  const engagementDisplay = lastAnalysis?.engagement ?? testingSummary?.engagement_status ?? null

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Live Classroom Analysis"
        eyebrowIcon={Radio}
        title={
          entry
            ? `${entry.subject_code ? `${entry.subject_code} · ` : ''}${entry.subject_name} · Div ${entry.division_name}${entry.batch ? ` (${entry.batch})` : ''}`
            : 'Live Classroom'
        }
        detail={
          isTestingSession
            ? 'Testing Session active: real-time camera, student recognition, and engagement status without altering official attendance.'
            : 'Open your live webcam stream, verify student face recognition, and inspect engagement telemetry.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={secondaryButton} onClick={() => navigate(`${base}/history`)}>
              <History className="size-4" />
              Session History
            </button>
            <button type="button" className={secondaryButton} onClick={() => navigate(`${base}/timetable`)}>
              <ArrowLeft className="size-4" />
              Back to Timetable
            </button>
          </div>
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
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Division & Batch</p>
                <p className="mt-1.5 text-lg font-bold text-[#1E293B]">
                  Division {entry.division_name}
                  {entry.batch ? ` · Batch ${entry.batch}` : ''}
                </p>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  {entry.academic_year}
                  {entry.faculty_name || session?.faculty_name ? ` · ${session?.faculty_name ?? entry.faculty_name}` : ''}
                </p>
              </Card>
              <Card>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Subject & Schedule</p>
                <p className="mt-1.5 text-lg font-bold text-[#1E293B]">
                  {entry.subject_code ? `${entry.subject_code} · ` : ''}
                  {entry.subject_name}
                </p>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  {WEEKDAYS[entry.day_of_week] ?? 'Day'} · {entry.starts_at.slice(0, 5)}–{entry.ends_at.slice(0, 5)}
                  {entry.room ? ` · Room ${entry.room}` : ''}
                </p>
              </Card>
              <Card>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Session Mode & Status</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {session ? (
                    <StatusBadge tone={isTestingSession ? 'gold' : 'maroon'} dot>
                      {isTestingSession ? 'Testing Session' : 'Scheduled Session'}
                    </StatusBadge>
                  ) : (
                    <StatusBadge tone={policy.testing_mode ? 'gold' : 'slate'} dot>
                      {policy.testing_mode ? 'Testing Mode · Anytime' : 'Production Policy'}
                    </StatusBadge>
                  )}
                  <StatusBadge tone={statusToneFor(session?.status ?? 'scheduled')}>
                    {(session?.status ?? 'ready').replaceAll('_', ' ')}
                  </StatusBadge>
                </div>
              </Card>
            </div>

            {!session && (
              <Card>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="text-base font-bold text-[#1E293B]">Start Live Class Analysis</h2>
                    <p className="mt-1 text-sm text-[#64748B]">
                      Reference schedule: {WEEKDAYS[entry.day_of_week]} · {entry.starts_at.slice(0, 5)}–
                      {entry.ends_at.slice(0, 5)}
                      {entry.room ? ` · Room ${entry.room}` : ''}
                    </p>
                  </div>
                  {policy.testing_mode && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                      <FlaskConical className="size-3.5" />
                      Testing Mode Enabled
                    </span>
                  )}
                </div>

                {policy.testing_mode && !startableInSlot && (
                  <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs leading-5 text-amber-900">
                    Starting outside the scheduled slot classifies this run as a <strong>Testing Session</strong>. Your
                    live camera, face recognition, and engagement pipeline run normally, while official attendance and
                    academic analytics stay untouched.
                  </div>
                )}

                <form onSubmit={startLecture} className="mt-4 flex flex-wrap items-end gap-3">
                  <Field
                    label="Lecture / Test Topic (optional)"
                    value={topic}
                    onChange={(event) => setTopic(event.target.value)}
                    placeholder="e.g., Camera & Face Recognition Verification"
                    className="min-w-64 flex-1"
                  />
                  <button type="submit" className={primaryButton} disabled={!canStart || busy}>
                    <Play className="size-4" />
                    {busy ? 'Starting…' : 'Start Live Analysis'}
                  </button>
                </form>

                {!policy.testing_mode && !startableInSlot && (
                  <p className="mt-3 text-xs text-[#64748B]">
                    Production policy is active: this lecture can only start within its scheduled slot window.
                  </p>
                )}
              </Card>
            )}

            {session && isTestingSession && (
              <>
                <Card>
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge tone="gold" dot>
                          Testing Session
                        </StatusBadge>
                        <StatusBadge tone={statusToneFor(session.status)}>
                          {session.status.replaceAll('_', ' ')}
                        </StatusBadge>
                        <span className="text-xs text-[#64748B]">
                          Started {session.started_at ? new Date(session.started_at).toLocaleString() : '—'}
                        </span>
                      </div>
                      <p className="text-xs text-[#64748B]">
                        Original slot: {WEEKDAYS[entry.day_of_week]} {entry.starts_at.slice(0, 5)}–
                        {entry.ends_at.slice(0, 5)} · Results saved strictly to Testing Session History (never mixed
                        with official attendance).
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <LiveElapsedTimer
                        startedAt={session.started_at}
                        endedAt={session.ended_at}
                        fallbackSeconds={testingSummary?.duration_seconds ?? 0}
                      />
                      {!terminal ? (
                        <button
                          type="button"
                          className="inline-flex items-center gap-2 rounded-xl bg-rose-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-800 disabled:opacity-50 cursor-pointer"
                          disabled={busy}
                          onClick={() => void stopTestingSession()}
                        >
                          <Square className="size-4 fill-current" />
                          {busy ? 'Saving…' : 'Stop Live Analysis'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={primaryButton}
                          onClick={() => {
                            setSession(null)
                            setTestingSummary(null)
                            setLastAnalysis(null)
                            setNotice('')
                          }}
                        >
                          <Play className="size-4" />
                          New Testing Run
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-xl border border-[#E2E8F0] bg-[#FAF9F6] px-3.5 py-2.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Camera Connection</p>
                      <p className="mt-1 text-sm font-semibold text-[#1E293B]">
                        {terminal
                          ? 'Stopped'
                          : cameraError
                            ? 'Permission / Device Error'
                            : cameraConnected
                              ? 'Connected (Live)'
                              : 'Connecting…'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#E2E8F0] bg-[#FAF9F6] px-3.5 py-2.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Face Detection</p>
                      <p className="mt-1 text-sm font-semibold text-[#1E293B]">{faceDetectionStatus}</p>
                    </div>
                    <div className="rounded-xl border border-[#E2E8F0] bg-[#FAF9F6] px-3.5 py-2.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                        Student Recognition
                      </p>
                      <p className="mt-1 text-sm font-semibold text-[#1E293B]">
                        {testingSummary?.recognized_students_count ?? 0} identified ·{' '}
                        {testingSummary?.unknown_faces_count ?? 0} unknown
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#E2E8F0] bg-[#FAF9F6] px-3.5 py-2.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                        Engagement Analysis
                      </p>
                      <p className="mt-1 text-sm font-semibold text-[#1E293B] capitalize">
                        {engagementDisplay ? engagementDisplay.category.replaceAll('_', ' ') : 'Pending'}
                        {engagementDisplay?.confidence != null
                          ? ` (${Math.round(engagementDisplay.confidence * 100)}%)`
                          : ''}
                      </p>
                    </div>
                  </div>
                </Card>

                <div className="grid items-start gap-5 xl:grid-cols-[1.05fr_.95fr]">
                  <Card>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="rounded-xl border border-[#F8C8D1] bg-[#FDF2F4] p-2 text-[#800020]">
                          <Camera className="size-4" />
                        </div>
                        <div>
                          <h2 className="text-base font-bold text-[#1E293B]">Live Camera & Recognition Overlay</h2>
                          <p className="text-xs text-[#64748B]">
                            Matching against {lastAnalysis?.enrolled_gallery_size ?? testingSummary?.enrolled_students_count ?? 0}{' '}
                            enrolled gallery student(s) in Div {entry.division_name}
                          </p>
                        </div>
                      </div>
                      {!terminal && (
                        <div className="flex items-center gap-2">
                          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={autoAnalyze}
                              onChange={(e) => setAutoAnalyze(e.target.checked)}
                              className="rounded border-[#CBD5E1] text-[#800020]"
                            />
                            Auto-scan (live)
                          </label>
                          <button
                            type="button"
                            className={secondaryButton}
                            disabled={!cameraConnected || scanningFaces || busy}
                            onClick={() => void analyzeTestingFrame()}
                          >
                            <Camera className="size-3.5" />
                            {scanningFaces ? 'Analyzing…' : 'Scan Frame'}
                          </button>
                        </div>
                      )}
                    </div>

                    {lastAnalysis?.enrolled_gallery_size === 0 && (
                      <div className="mt-3">
                        <Notice tone="error">
                          No eligible face enrollments are available in {entry.division_name}. Ask an Admin to
                          verify the students’ division, active face enrollment and current consent. Then scan again.
                        </Notice>
                      </div>
                    )}

                    <div className="relative mt-4 overflow-hidden rounded-xl bg-slate-900">
                      {cameraActive ? (
                        <>
                          <video ref={videoRef} autoPlay muted playsInline className="aspect-video w-full object-cover" />
                          <canvas
                            ref={overlayRef}
                            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                          />
                        </>
                      ) : (
                        <div className="grid aspect-video place-items-center text-sm text-slate-300">
                          Testing Session camera stream stopped.
                        </div>
                      )}
                    </div>

                    {cameraError && (
                      <div className="mt-3">
                        <Notice tone="error">{cameraError}</Notice>
                      </div>
                    )}

                    <div className="mt-4 rounded-xl border border-[#E2E8F0] bg-[#FAF9F6] p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#64748B]">
                          <Activity className="size-3.5 text-[#800020]" />
                          Engagement Model Status (MobileNetV2)
                        </span>
                        <StatusBadge tone={engagementDisplay?.service_reachable ? 'green' : engagementDisplay?.configured ? 'amber' : 'red'}>
                          {engagementDisplay?.service_reachable
                            ? 'Pipeline Ready'
                            : engagementDisplay?.configured
                              ? 'Service Offline'
                              : 'Insufficient Evidence'}
                        </StatusBadge>
                      </div>
                      <p className="mt-1.5 text-xs text-[#475569]">
                        {lastAnalysis?.latest_classroom_engagement?.error
                          ? lastAnalysis.latest_classroom_engagement.error
                          : engagementDisplay?.message ??
                            'Observable orientation/activity indicators only — anonymous classroom-level aggregate.'}
                      </p>
                      {lastAnalysis?.latest_classroom_engagement && !lastAnalysis.latest_classroom_engagement.error && (
                        <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs text-[#334155] sm:grid-cols-4">
                          <div>People: <strong>{lastAnalysis.latest_classroom_engagement.people_detected}</strong></div>
                          <div>Valid crops: <strong>{lastAnalysis.latest_classroom_engagement.valid_crops}</strong></div>
                          <div>Rejected: <strong>{lastAnalysis.latest_classroom_engagement.rejected_crops}</strong></div>
                          <div>
                            Latency / FPS:{' '}
                            <strong>
                              {lastAnalysis.latest_classroom_engagement.total_ms.toFixed(0)}ms ·{' '}
                              {lastAnalysis.latest_classroom_engagement.fps.toFixed(1)} fps
                            </strong>
                          </div>
                          <div className="col-span-2 sm:col-span-4 text-[#475569]">
                            Latest orientation counts — Oriented: <strong>{lastAnalysis.latest_classroom_engagement.counts.oriented}</strong> ·
                            Diverted: <strong>{lastAnalysis.latest_classroom_engagement.counts.diverted}</strong> ·
                            Obscured: <strong>{lastAnalysis.latest_classroom_engagement.counts.obscured}</strong>
                          </div>
                          {lastAnalysis.classroom_engagement && (
                            <div className="col-span-2 sm:col-span-4 border-t border-[#E2E8F0] pt-1.5 text-[#334155]">
                              Combined Activity Score:{' '}
                              <strong>
                                {(lastAnalysis.classroom_engagement.combined_score ?? lastAnalysis.classroom_engagement.orientation_index) != null
                                  ? `${lastAnalysis.classroom_engagement.combined_score ?? lastAnalysis.classroom_engagement.orientation_index} / 100`
                                  : 'Insufficient evidence'}
                              </strong>
                              {lastAnalysis.face_recognition_ms != null && (
                                <> · Face ID: <strong>{lastAnalysis.face_recognition_ms}ms</strong></>
                              )}
                              {lastAnalysis.classroom_engagement.diverted_percentage != null && (
                                <> · Diverted: <strong>{lastAnalysis.classroom_engagement.diverted_percentage}%</strong> · Obscured: <strong>{lastAnalysis.classroom_engagement.obscured_percentage}%</strong></>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </Card>

                  <div className="space-y-5">
                    <Card>
                      <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="rounded-xl border border-[#F8C8D1] bg-[#FDF2F4] p-2 text-[#800020]">
                            <Users className="size-4" />
                          </div>
                          <div>
                            <h2 className="text-base font-bold text-[#1E293B]">Recognized Students</h2>
                            <p className="text-xs text-[#64748B]">
                              Deduplicated identities · {testingSummary?.unknown_faces_count ?? 0} unknown ·{' '}
                              {testingSummary?.uncertain_faces_count ?? 0} uncertain
                            </p>
                          </div>
                        </div>
                      </div>

                      {!testingSummary || testingSummary.recognized_students.length === 0 ? (
                        <div className="mt-4 rounded-xl border border-dashed border-[#CBD5E1] bg-[#FAF9F6] px-4 py-6 text-center text-xs text-[#64748B]">
                          No enrolled students identified yet. Position an enrolled student before the camera while live
                          analysis is running.
                        </div>
                      ) : (
                        <div className="mt-4 space-y-2.5">
                          {testingSummary.recognized_students.map((student) => (
                            <div
                              key={student.student_id}
                              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#FAF9F6] px-3.5 py-2.5"
                            >
                              <div>
                                <p className="text-sm font-semibold text-[#1E293B]">{student.full_name}</p>
                                <p className="text-xs text-[#64748B]">
                                  {student.enrollment_number} · Div {student.division_name}
                                  {student.batch_name ? ` · Batch ${student.batch_name}` : ''}
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                {student.best_confidence != null && (
                                  <StatusBadge tone="green">
                                    {Math.round(student.best_confidence * 100)}% match
                                  </StatusBadge>
                                )}
                                <span className="rounded-lg border border-[#E2E8F0] bg-white px-2 py-0.5 text-[11px] font-medium text-[#475569]">
                                  {student.detections}× seen
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </Card>

                    <Card>
                      <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
                        <ShieldAlert className="size-4 text-[#800020]" />
                        <h2 className="text-base font-bold text-[#1E293B]">Latest Frame Detections</h2>
                      </div>
                      {!lastAnalysis || lastAnalysis.detections.length === 0 ? (
                        <p className="mt-3 text-xs text-[#64748B]">
                          {lastAnalysis
                            ? 'Last scanned frame contained 0 detected faces.'
                            : 'Live frame results will appear here once camera scanning begins.'}
                        </p>
                      ) : (
                        <div className="mt-3 space-y-2">
                          {lastAnalysis.detections.map((det, idx) => (
                            <div
                              key={`${det.label}-${idx}`}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#FAF9F6] px-3 py-2 text-xs"
                            >
                              <div>
                                <p className="font-semibold text-[#1E293B]">{det.label}</p>
                                <p className="text-[#64748B]">{det.message}</p>
                              </div>
                              <div className="flex items-center gap-2">
                                <StatusBadge
                                  tone={
                                    det.status === 'matched' || det.status === 'recognized'
                                      ? 'green'
                                      : det.status === 'uncertain' || (det.status as string) === 'uncertain_manual_verification'
                                        ? 'amber'
                                        : 'red'
                                  }
                                >
                                  {det.status}
                                </StatusBadge>
                                {det.confidence != null && (
                                  <span className="font-mono font-semibold text-[#334155]">
                                    {(det.confidence * 100).toFixed(1)}%
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </Card>
                  </div>
                </div>
              </>
            )}

            {session && !isTestingSession && (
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
                    {recognitionNote && (
                      <div className="mt-3">
                        <Notice tone="success">{recognitionNote}</Notice>
                      </div>
                    )}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#FAF9F6] px-4 py-3 text-xs text-[#475569]">
                      <span>
                        Preview runs locally. Scan on demand to match enrolled division faces, or use manual controls
                        below.
                      </span>
                      {session.status === 'attendance_collection' && cameraActive && !cameraError && (
                        <button
                          type="button"
                          disabled={scanningFaces || busy}
                          onClick={() => void scanAttendanceFromCamera()}
                          className={secondaryButton}
                        >
                          <Camera className="size-3.5" />
                          {scanningFaces ? 'Recognizing…' : 'Recognize Enrolled Faces'}
                        </button>
                      )}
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
                                <div className="grid size-9 place-items-center rounded-full border border-[#F8C8D1] bg-[#FDF2F4] text-xs font-bold text-[#800020]">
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
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-base font-bold text-[#1E293B]">Engagement Monitoring Phase</h2>
                      <StatusBadge
                        tone={
                          engagementAnalysis?.engagement_status?.service_reachable
                            ? 'green'
                            : engagementAnalysis?.engagement_status?.configured
                              ? 'amber'
                              : 'slate'
                        }
                      >
                        {engagementAnalysis?.engagement_status?.service_reachable
                          ? 'Pipeline Active'
                          : engagementAnalysis?.engagement_status?.status?.replaceAll('_', ' ') ?? 'Monitoring'}
                      </StatusBadge>
                    </div>
                    <p className="mt-2 text-xs leading-5 text-[#64748B]">
                      Observable orientation/activity indicators only (anonymous classroom-level aggregate; never linked to student attendance or identity).
                    </p>
                    {engagementAnalysis?.latest_classroom_engagement?.error ? (
                      <div className="mt-3">
                        <Notice tone="error">{engagementAnalysis.latest_classroom_engagement.error}</Notice>
                      </div>
                    ) : engagementAnalysis?.latest_classroom_engagement ? (
                      <div className="mt-3 space-y-2 rounded-xl border border-[#E2E8F0] bg-[#FAF9F6] p-3 text-xs text-[#334155]">
                        <div className="grid grid-cols-2 gap-2">
                          <div>People detected: <strong>{engagementAnalysis.latest_classroom_engagement.people_detected}</strong></div>
                          <div>Valid / Rejected: <strong>{engagementAnalysis.latest_classroom_engagement.valid_crops} / {engagementAnalysis.latest_classroom_engagement.rejected_crops}</strong></div>
                          <div>Latency: <strong>{engagementAnalysis.latest_classroom_engagement.total_ms.toFixed(0)} ms</strong></div>
                          <div>FPS: <strong>{engagementAnalysis.latest_classroom_engagement.fps.toFixed(1)}</strong></div>
                        </div>
                        <div className="border-t border-[#E2E8F0] pt-2 text-[#475569]">
                          Latest: Oriented <strong>{engagementAnalysis.latest_classroom_engagement.counts.oriented}</strong> ·
                          Diverted <strong>{engagementAnalysis.latest_classroom_engagement.counts.diverted}</strong> ·
                          Obscured <strong>{engagementAnalysis.latest_classroom_engagement.counts.obscured}</strong>
                        </div>
                        <div className="text-[#64748B]">
                          Orientation Index:{' '}
                          <strong>
                            {engagementAnalysis.classroom_engagement.orientation_index != null
                              ? `${engagementAnalysis.classroom_engagement.orientation_index} / 100`
                              : 'Insufficient evidence'}
                          </strong>
                          {' '}· Observations: <strong>{engagementAnalysis.classroom_engagement.total_observations}</strong> ·
                          Valid crops: <strong>{engagementAnalysis.classroom_engagement.total_valid_crops}</strong>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-3 text-xs text-[#64748B]">
                        Waiting for camera frames from the active lecture stream…
                      </p>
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
>>>>>>> Stashed changes
}
