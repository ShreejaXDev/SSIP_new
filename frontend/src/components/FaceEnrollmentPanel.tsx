import { AlertTriangle, Camera, CheckCircle2, RefreshCw, ShieldCheck, VideoOff, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Notice, primaryButton, secondaryButton } from './FormBits'
import { StatusBadge } from './ui'
import { api } from '../services/api'
import { errorMessage } from '../services/errors'

export type FaceValidationFeedback = {
  face_detected: boolean
  face_count: number
  quality_ok: boolean
  status_code: string
  message: string
  quality_score: number
  brightness: number | null
  sharpness: number | null
  face_size_px: number | null
  detection_confidence: number | null
  bbox: [number, number, number, number] | null
}

export type CapturedFaceSample = {
  dataUrl: string
  qualityScore: number
  capturedAt: string
}

const MAX_SAMPLES = 3
const SAMPLE_HINTS = [
  'Sample 1: Look straight at the camera with a neutral expression.',
  'Sample 2 (optional): Turn your head slightly left/right for stronger recognition.',
  'Sample 3 (optional): Look slightly the other way or smile naturally.',
]

export default function FaceEnrollmentPanel({
  samples,
  onSamplesChange,
  consentGiven,
  onConsentChange,
  enrollmentStatusLabel,
  enrollmentTone = 'slate',
  disabled = false,
}: {
  samples: CapturedFaceSample[]
  onSamplesChange: (next: CapturedFaceSample[]) => void
  consentGiven: boolean
  onConsentChange: (checked: boolean) => void
  enrollmentStatusLabel: string
  enrollmentTone?: 'green' | 'amber' | 'red' | 'slate'
  disabled?: boolean
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const validatingRef = useRef(false)

  const [cameraOn, setCameraOn] = useState(false)
  const [startingCamera, setStartingCamera] = useState(false)
  const [capturing, setCapturing] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const [permissionDenied, setPermissionDenied] = useState(false)
  const [captureError, setCaptureError] = useState('')
  const [validation, setValidation] = useState<FaceValidationFeedback | null>(null)
  const [frameSize, setFrameSize] = useState<{ w: number; h: number }>({ w: 640, h: 480 })

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setCameraOn(false)
    setValidation(null)
  }, [])

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop())
        streamRef.current = null
      }
    }
  }, [])

  const grabFrameDataUrl = useCallback((): string | null => {
    const video = videoRef.current
    if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return null
    let canvas = canvasRef.current
    if (!canvas) {
      canvas = document.createElement('canvas')
      canvasRef.current = canvas
    }
    const targetW = Math.min(640, video.videoWidth)
    const targetH = Math.round((video.videoHeight / video.videoWidth) * targetW)
    canvas.width = targetW
    canvas.height = targetH
    setFrameSize({ w: targetW, h: targetH })
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(video, 0, 0, targetW, targetH)
    return canvas.toDataURL('image/jpeg', 0.9)
  }, [])

  const startCamera = useCallback(async () => {
    setCameraError('')
    setCaptureError('')
    setPermissionDenied(false)
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('This browser does not support webcam capture (MediaDevices API unavailable).')
      return
    }
    setStartingCamera(true)
    try {
      stopCamera()
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      })
      streamRef.current = stream
      setCameraOn(true)
      // Attach stream once element is mounted/updated
      window.requestAnimationFrame(() => {
        if (videoRef.current && streamRef.current) {
          videoRef.current.srcObject = streamRef.current
        }
      })
    } catch (reason) {
      const name = reason && typeof reason === 'object' && 'name' in reason ? String((reason as { name: string }).name) : ''
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setPermissionDenied(true)
        setCameraError('Camera access was denied by the browser.')
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setCameraError('No webcam was detected on this device. Connect a camera and try again.')
      } else if (name === 'NotReadableError' || name === 'TrackStartError') {
        setCameraError('Your webcam is currently busy in another application. Close it and retry.')
      } else {
        setCameraError('Unable to access webcam. Check browser permissions and device connection.')
      }
      stopCamera()
    } finally {
      setStartingCamera(false)
    }
  }, [stopCamera])

  useEffect(() => {
    if (cameraOn && videoRef.current && streamRef.current && videoRef.current.srcObject !== streamRef.current) {
      videoRef.current.srcObject = streamRef.current
    }
  }, [cameraOn])

  useEffect(() => {
    if (!cameraOn) return
    let alive = true
    const runCheck = async () => {
      if (!alive || validatingRef.current || capturing) return
      const frame = grabFrameDataUrl()
      if (!frame) return
      validatingRef.current = true
      try {
        const { data } = await api.post<FaceValidationFeedback>('/students/face/validate', { image: frame })
        if (alive) setValidation(data)
      } catch {
        // Ignore transient validation polling errors; capture validates strictly.
      } finally {
        validatingRef.current = false
      }
    }
    const timer = window.setInterval(() => {
      void runCheck()
    }, 750)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [cameraOn, capturing, grabFrameDataUrl])

  async function captureFace() {
    setCaptureError('')
    if (!consentGiven) {
      setCaptureError('Confirm student biometric consent before capturing face samples.')
      return
    }
    if (samples.length >= MAX_SAMPLES) {
      setCaptureError(`Maximum of ${MAX_SAMPLES} samples captured. Click Retake to replace them.`)
      return
    }
    const frame = grabFrameDataUrl()
    if (!frame) {
      setCaptureError('Camera stream is still initializing. Wait a moment and try again.')
      return
    }
    setCapturing(true)
    try {
      const { data } = await api.post<FaceValidationFeedback>('/students/face/validate', { image: frame })
      setValidation(data)
      if (!data.quality_ok) {
        setCaptureError(data.message)
        return
      }
      onSamplesChange([
        ...samples,
        { dataUrl: frame, qualityScore: data.quality_score, capturedAt: new Date().toLocaleTimeString() },
      ])
    } catch (reason) {
      setCaptureError(errorMessage(reason))
    } finally {
      setCapturing(false)
    }
  }

  function retakeAll() {
    setCaptureError('')
    onSamplesChange([])
    if (!cameraOn) void startCamera()
  }

  function removeSample(index: number) {
    setCaptureError('')
    onSamplesChange(samples.filter((_, idx) => idx !== index))
  }

  const detectionStatus = !cameraOn
    ? 'Camera inactive'
    : !validation
      ? 'Scanning frame…'
      : validation.face_count === 0
        ? 'No face detected'
        : validation.face_count > 1
          ? `Multiple faces (${validation.face_count})`
          : '1 face detected'

  const detectionTone: 'green' | 'amber' | 'red' | 'slate' = !cameraOn
    ? 'slate'
    : !validation
      ? 'amber'
      : validation.face_count === 1
        ? 'green'
        : 'red'

  const qualityStatus = !cameraOn
    ? 'Waiting for camera'
    : !validation
      ? 'Checking lighting & sharpness…'
      : validation.quality_ok
        ? `Ready (${Math.round(validation.quality_score * 100)}%)`
        : validation.status_code.replaceAll('_', ' ')

  const qualityTone: 'green' | 'amber' | 'red' | 'slate' = !cameraOn
    ? 'slate'
    : !validation
      ? 'amber'
      : validation.quality_ok
        ? 'green'
        : 'amber'

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#F8C8D1] bg-[#FDF2F4]/60 p-4">
        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={consentGiven}
            disabled={disabled}
            onChange={(e) => {
              onConsentChange(e.target.checked)
              setCaptureError('')
            }}
            className="mt-1 size-4 accent-[#800020]"
          />
          <div className="text-xs leading-5 text-[#334155]">
            <p className="font-bold text-[#1E293B] flex items-center gap-1.5">
              <ShieldCheck className="size-4 text-[#800020]" />
              Biometric Consent Confirmation
            </p>
            <p className="mt-0.5 text-[#475569]">
              I confirm that the student has consented to capturing their face for encrypted SFace biometric enrollment,
              used strictly for classroom attendance and authorized lecture analytics. Raw webcam frames are not stored.
            </p>
          </div>
        </label>
      </div>

      {cameraError && <Notice tone="error">{cameraError}</Notice>}
      {permissionDenied && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-5 text-amber-900">
          <p className="font-bold">How to enable camera access:</p>
          <ol className="mt-1 list-decimal pl-4 space-y-0.5">
            <li>Click the camera or lock icon in your browser&apos;s address bar.</li>
            <li>Set <strong>Camera</strong> permission to <strong>Allow</strong> for this site.</li>
            <li>Click <strong>Start Camera</strong> below to retry.</li>
          </ol>
        </div>
      )}
      {captureError && <Notice tone="error">{captureError}</Notice>}

      <div className="grid gap-4 lg:grid-cols-[1.25fr_0.95fr]">
        <div className="space-y-3">
          <div className="relative overflow-hidden rounded-2xl border border-[#E2E8F0] bg-slate-950 aspect-[4/3]">
            {cameraOn ? (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  className="h-full w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div
                    className={`h-[68%] w-[48%] rounded-full border-2 border-dashed transition-colors ${
                      validation?.quality_ok
                        ? 'border-emerald-400/90'
                        : validation?.face_detected
                          ? 'border-amber-300/90'
                          : 'border-white/50'
                    }`}
                  />
                </div>
                {validation?.bbox && (
                  <div
                    className={`pointer-events-none absolute rounded-lg border-2 transition-all ${
                      validation.quality_ok ? 'border-emerald-400' : 'border-amber-400'
                    }`}
                    style={{
                      left: `${(validation.bbox[0] / frameSize.w) * 100}%`,
                      top: `${(validation.bbox[1] / frameSize.h) * 100}%`,
                      width: `${(validation.bbox[2] / frameSize.w) * 100}%`,
                      height: `${(validation.bbox[3] / frameSize.h) * 100}%`,
                    }}
                  />
                )}
              </>
            ) : (
              <div className="flex h-full flex-col items-center justify-center px-6 text-center text-slate-300">
                <VideoOff className="size-10 text-slate-500" />
                <p className="mt-3 text-sm font-semibold text-white">Live Webcam Inactive</p>
                <p className="mt-1 max-w-xs text-xs text-slate-400">
                  Click <strong>Start Camera</strong> to open your device webcam, verify lighting, and capture clear face
                  samples.
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!cameraOn ? (
              <button
                type="button"
                disabled={startingCamera || disabled}
                onClick={() => void startCamera()}
                className={primaryButton}
              >
                <Camera className="size-4" />
                {startingCamera ? 'Starting Camera…' : 'Start Camera'}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={capturing || disabled || samples.length >= MAX_SAMPLES}
                  onClick={() => void captureFace()}
                  className={primaryButton}
                >
                  <Camera className="size-4" />
                  {capturing
                    ? 'Validating…'
                    : samples.length >= MAX_SAMPLES
                      ? `${MAX_SAMPLES}/${MAX_SAMPLES} Captured`
                      : `Capture Face (${samples.length}/${MAX_SAMPLES})`}
                </button>
                <button type="button" onClick={stopCamera} className={secondaryButton}>
                  <VideoOff className="size-4" />
                  Stop Camera
                </button>
              </>
            )}
            {samples.length > 0 && (
              <button type="button" disabled={disabled} onClick={retakeAll} className={secondaryButton}>
                <RefreshCw className="size-4" />
                Retake
              </button>
            )}
          </div>
        </div>

        <div className="space-y-3">
          <div className="rounded-2xl border border-[#E2E8F0] bg-[#FAF9F6] p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Live Face Diagnostics</h3>
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-[#475569]">Face Detection</span>
                <StatusBadge tone={detectionTone} dot>
                  {detectionStatus}
                </StatusBadge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-[#475569]">Face Quality</span>
                <StatusBadge tone={qualityTone} dot>
                  {qualityStatus}
                </StatusBadge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-[#475569]">Enrollment Status</span>
                <StatusBadge tone={enrollmentTone} dot>
                  {enrollmentStatusLabel}
                </StatusBadge>
              </div>
            </div>

            {validation && (
              <div
                className={`rounded-xl border px-3 py-2 text-xs font-medium flex items-start gap-2 ${
                  validation.quality_ok
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-amber-200 bg-amber-50 text-amber-900'
                }`}
              >
                {validation.quality_ok ? (
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                )}
                <span>{validation.message}</span>
              </div>
            )}

            <div className="rounded-xl border border-[#E2E8F0] bg-white p-3 text-xs text-[#475569]">
              <p className="font-semibold text-[#1E293B]">Capture Guidance</p>
              <p className="mt-1">
                {SAMPLE_HINTS[Math.min(samples.length, SAMPLE_HINTS.length - 1)]}
              </p>
              <ul className="mt-2 list-disc space-y-0.5 pl-4 text-[11px] text-[#64748B]">
                <li>Ensure only one person is in front of the camera.</li>
                <li>Keep even front lighting and avoid strong backlight.</li>
                <li>Capture 1 to 3 clear samples before submitting.</li>
              </ul>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Captured Samples ({samples.length}/{MAX_SAMPLES})
              </h3>
            </div>
            {samples.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#E2E8F0] bg-[#FAF9F6] px-3 py-5 text-center text-xs text-[#64748B]">
                No face frames captured yet.
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {samples.map((sample, index) => (
                  <div key={`${sample.capturedAt}-${index}`} className="relative overflow-hidden rounded-xl border border-[#E2E8F0] bg-slate-900">
                    <img
                      src={sample.dataUrl}
                      alt={`Captured face sample ${index + 1}`}
                      className="aspect-square w-full object-cover"
                    />
                    <span className="absolute bottom-1 left-1 rounded bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {Math.round(sample.qualityScore * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => removeSample(index)}
                      aria-label={`Remove sample ${index + 1}`}
                      className="absolute right-1 top-1 rounded-full bg-slate-900/80 p-1 text-white hover:bg-rose-700"
                    >
                      <X className="size-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
