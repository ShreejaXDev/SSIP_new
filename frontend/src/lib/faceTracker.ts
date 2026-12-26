/**
 * Lightweight real-time client-side face-box tracker.
 *
 * The backend runs authoritative YuNet + SFace recognition, which can lag
 * behind a live 30–60 fps webcam feed over HTTP / remote database RTT.
 * This tracker anchors each recognized face box on a compact grayscale
 * snapshot of the exact frame sent to the backend, catches up through the
 * intermediate frames captured while the request was in flight, and keeps
 * following the face every animation frame using zero-mean SAD correlation.
 */

export type NormalizedBox = {
  /** Center X in [0..1] video coordinates */
  cx: number
  /** Center Y in [0..1] video coordinates */
  cy: number
  /** Width in [0..1] video coordinates */
  w: number
  /** Height in [0..1] video coordinates */
  h: number
}

export type GrayFrame = {
  width: number
  height: number
  data: Uint8Array
  timestamp: number
}

export type TrackMeta = {
  key: string
  label: string
  status: string
  confidence: number | null
}

type FaceTrack = TrackMeta & {
  /** Current tracked box in normalized [0..1] coordinates */
  box: NormalizedBox
  /** Smoothed display box rendered on the overlay canvas */
  displayBox: NormalizedBox
  /** Normalized face-core template (zero-mean luminance floats) */
  template: Float32Array
  tw: number
  th: number
  /** Last reliable template match timestamp */
  lastGoodMatchAt: number
  /** Last time the backend confirmed this detection */
  lastConfirmedAt: number
  /** Consecutive low-confidence frames */
  missedFrames: number
}

const MAX_HISTORY_FRAMES = 75
const HISTORY_MIN_INTERVAL_MS = 30
const TRACK_WIDTH = 160
const TRACK_MAX_HEIGHT = 120
const TEMPLATE_INSET_X = 0.14
const TEMPLATE_INSET_Y = 0.14
const MAX_STEP_MAD = 36 // Max acceptable zero-mean absolute diff per pixel
const MAX_STALE_MS = 4000
const MAX_MISSED_FRAMES = 18

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value
}

function extractTemplate(
  frame: GrayFrame,
  box: NormalizedBox,
): { template: Float32Array; tw: number; th: number; x0: number; y0: number } | null {
  const fullW = box.w * frame.width
  const fullH = box.h * frame.height
  const padX = fullW * TEMPLATE_INSET_X
  const padY = fullH * TEMPLATE_INSET_Y

  const x0 = Math.round(clamp((box.cx - box.w / 2) * frame.width + padX, 0, frame.width - 4))
  const y0 = Math.round(clamp((box.cy - box.h / 2) * frame.height + padY, 0, frame.height - 4))
  const x1 = Math.round(clamp((box.cx + box.w / 2) * frame.width - padX, x0 + 4, frame.width))
  const y1 = Math.round(clamp((box.cy + box.h / 2) * frame.height - padY, y0 + 4, frame.height))

  const tw = x1 - x0
  const th = y1 - y0
  if (tw < 6 || th < 6) return null

  const size = tw * th
  const template = new Float32Array(size)
  let sum = 0
  const src = frame.data
  const fw = frame.width
  for (let y = 0; y < th; y++) {
    const rowOff = (y0 + y) * fw + x0
    const dstOff = y * tw
    for (let x = 0; x < tw; x++) {
      const val = src[rowOff + x]
      template[dstOff + x] = val
      sum += val
    }
  }
  const mean = sum / size
  let variance = 0
  for (let i = 0; i < size; i++) {
    const centered = template[i] - mean
    template[i] = centered
    variance += centered * centered
  }
  // Reject completely flat regions (e.g. blank wall)
  if (variance / size < 18) return null
  return { template, tw, th, x0, y0 }
}

function searchTemplate(
  frame: GrayFrame,
  template: Float32Array,
  tw: number,
  th: number,
  centerX: number,
  centerY: number,
  radiusX: number,
  radiusY: number,
): { cx: number; cy: number; mad: number } | null {
  const fw = frame.width
  const fh = frame.height
  const src = frame.data

  const maxX0 = fw - tw
  const maxY0 = fh - th
  if (maxX0 < 0 || maxY0 < 0) return null

  const targetX0 = Math.round(centerX - tw / 2)
  const targetY0 = Math.round(centerY - th / 2)
  const minX = Math.max(0, targetX0 - radiusX)
  const maxX = Math.min(maxX0, targetX0 + radiusX)
  const minY = Math.max(0, targetY0 - radiusY)
  const maxY = Math.min(maxY0, targetY0 + radiusY)

  // Subsample interior pixels for speed on coarse pass
  const coarseStep = Math.max(1, Math.min(2, Math.floor(Math.min(tw, th) / 10)))
  const sampleStride = Math.max(1, Math.floor(Math.min(tw, th) / 12))

  let bestX = targetX0
  let bestY = targetY0
  let bestMad = Number.POSITIVE_INFINITY

  const scoreAt = (x0: number, y0: number, stride: number): number => {
    let sum = 0
    let count = 0
    for (let y = 0; y < th; y += stride) {
      const rowOff = (y0 + y) * fw + x0
      for (let x = 0; x < tw; x += stride) {
        sum += src[rowOff + x]
        count += 1
      }
    }
    const mean = sum / count
    let diff = 0
    for (let y = 0; y < th; y += stride) {
      const rowOff = (y0 + y) * fw + x0
      const tplOff = y * tw
      for (let x = 0; x < tw; x += stride) {
        diff += Math.abs(src[rowOff + x] - mean - template[tplOff + x])
      }
    }
    return diff / count
  }

  for (let y0 = minY; y0 <= maxY; y0 += coarseStep) {
    for (let x0 = minX; x0 <= maxX; x0 += coarseStep) {
      const mad = scoreAt(x0, y0, sampleStride)
      if (mad < bestMad) {
        bestMad = mad
        bestX = x0
        bestY = y0
      }
    }
  }

  // Refine at 1-px resolution around coarse minimum
  const rMinX = Math.max(0, bestX - coarseStep)
  const rMaxX = Math.min(maxX0, bestX + coarseStep)
  const rMinY = Math.max(0, bestY - coarseStep)
  const rMaxY = Math.min(maxY0, bestY + coarseStep)
  const refineStride = Math.max(1, Math.floor(sampleStride / 2))

  for (let y0 = rMinY; y0 <= rMaxY; y0++) {
    for (let x0 = rMinX; x0 <= rMaxX; x0++) {
      const mad = scoreAt(x0, y0, refineStride)
      if (mad < bestMad) {
        bestMad = mad
        bestX = x0
        bestY = y0
      }
    }
  }

  if (!Number.isFinite(bestMad)) return null
  return {
    cx: bestX + tw / 2,
    cy: bestY + th / 2,
    mad: bestMad,
  }
}

export class ClientFaceTracker {
  private scratchCanvas: HTMLCanvasElement
  private scratchCtx: CanvasRenderingContext2D | null
  private history: GrayFrame[] = []
  private tracks = new Map<string, FaceTrack>()
  private lastTickAt = 0

  constructor() {
    this.scratchCanvas = document.createElement('canvas')
    this.scratchCtx = this.scratchCanvas.getContext('2d', { willReadFrequently: true })
  }

  captureFrame(video: HTMLVideoElement, timestamp: number, recordHistory = true): GrayFrame | null {
    if (!this.scratchCtx || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      return null
    }
    const aspect = video.videoHeight / video.videoWidth
    const width = TRACK_WIDTH
    const height = Math.max(48, Math.min(TRACK_MAX_HEIGHT, Math.round(width * aspect)))
    if (this.scratchCanvas.width !== width || this.scratchCanvas.height !== height) {
      this.scratchCanvas.width = width
      this.scratchCanvas.height = height
    }
    this.scratchCtx.drawImage(video, 0, 0, width, height)
    const rgba = this.scratchCtx.getImageData(0, 0, width, height).data
    const data = new Uint8Array(width * height)
    for (let i = 0, p = 0; i < data.length; i++, p += 4) {
      data[i] = (rgba[p] * 77 + rgba[p + 1] * 150 + rgba[p + 2] * 29) >> 8
    }
    const frame: GrayFrame = { width, height, data, timestamp }

    if (recordHistory) {
      const prev = this.history[this.history.length - 1]
      if (!prev || timestamp - prev.timestamp >= HISTORY_MIN_INTERVAL_MS) {
        this.history.push(frame)
        if (this.history.length > MAX_HISTORY_FRAMES) {
          this.history.shift()
        }
      }
    }
    return frame
  }

  /**
   * Anchor server detections onto the exact snapshot frame sent to the backend,
   * then propagate them forward through intermediate frames up to the live frame.
   */
  syncFromServer(
    sentFrame: GrayFrame | null,
    currentFrame: GrayFrame | null,
    frameWidth: number,
    frameHeight: number,
    detections: Array<TrackMeta & { bbox: [number, number, number, number] | null }>,
    now: number,
  ): void {
    const activeKeys = new Set<string>()
    const fw = frameWidth || 480
    const fh = frameHeight || 270

    for (const det of detections) {
      if (!det.bbox) continue
      const [bx, by, bw, bh] = det.bbox
      if (bw <= 0 || bh <= 0) continue

      const serverBox: NormalizedBox = {
        cx: clamp((bx + bw / 2) / fw, 0, 1),
        cy: clamp((by + bh / 2) / fh, 0, 1),
        w: clamp(bw / fw, 0.04, 1),
        h: clamp(bh / fh, 0.04, 1),
      }
      activeKeys.add(det.key)

      const existing = this.tracks.get(det.key)
      let propagatedBox = serverBox
      let template: Float32Array | null = null
      let tw = 0
      let th = 0
      let catchUpSucceeded = false

      if (sentFrame) {
        const extracted = extractTemplate(sentFrame, serverBox)
        if (extracted) {
          template = extracted.template
          tw = extracted.tw
          th = extracted.th
          let curCx = serverBox.cx * sentFrame.width
          let curCy = serverBox.cy * sentFrame.height
          let ok = true

          // Walk forward through intermediate grayscale frames captured during the HTTP request
          for (const hist of this.history) {
            if (hist.timestamp <= sentFrame.timestamp) continue
            if (hist.width !== sentFrame.width || hist.height !== sentFrame.height) continue
            const radiusX = Math.max(8, Math.round(tw * 0.45))
            const radiusY = Math.max(8, Math.round(th * 0.45))
            const hit = searchTemplate(hist, template, tw, th, curCx, curCy, radiusX, radiusY)
            if (hit && hit.mad <= MAX_STEP_MAD) {
              curCx = hit.cx
              curCy = hit.cy
            } else {
              ok = false
              break
            }
          }

          if (ok && currentFrame && currentFrame.width === sentFrame.width && currentFrame.height === sentFrame.height) {
            const radiusX = Math.max(10, Math.round(tw * 0.5))
            const radiusY = Math.max(10, Math.round(th * 0.5))
            const hit = searchTemplate(currentFrame, template, tw, th, curCx, curCy, radiusX, radiusY)
            if (hit && hit.mad <= MAX_STEP_MAD) {
              curCx = hit.cx
              curCy = hit.cy
            }
          }

          if (ok) {
            propagatedBox = {
              cx: clamp(curCx / sentFrame.width, 0, 1),
              cy: clamp(curCy / sentFrame.height, 0, 1),
              w: serverBox.w,
              h: serverBox.h,
            }
            catchUpSucceeded = true
          }
        }
      }

      // Refresh template on the current live frame when catch-up stayed locked
      if (catchUpSucceeded && currentFrame) {
        const liveTpl = extractTemplate(currentFrame, propagatedBox)
        if (liveTpl) {
          template = liveTpl.template
          tw = liveTpl.tw
          th = liveTpl.th
        }
      }

      if (!template) {
        // Fallback: preserve previous position if server bbox wasn't textured enough
        const fallbackDisplay = existing ? existing.displayBox : propagatedBox
        this.tracks.set(det.key, {
          key: det.key,
          label: det.label,
          status: det.status,
          confidence: det.confidence,
          box: propagatedBox,
          displayBox: fallbackDisplay,
          template: new Float32Array(0),
          tw: 0,
          th: 0,
          lastGoodMatchAt: now,
          lastConfirmedAt: now,
          missedFrames: 0,
        })
        continue
      }

      const displayBox = existing ? existing.displayBox : { ...propagatedBox }
      this.tracks.set(det.key, {
        key: det.key,
        label: det.label,
        status: det.status,
        confidence: det.confidence,
        box: propagatedBox,
        displayBox,
        template,
        tw,
        th,
        lastGoodMatchAt: now,
        lastConfirmedAt: now,
        missedFrames: 0,
      })
    }

    // Remove tracks not present in the latest authoritative server response
    for (const key of Array.from(this.tracks.keys())) {
      if (!activeKeys.has(key)) {
        this.tracks.delete(key)
      }
    }

    // Trim history older than the request we just processed
    if (sentFrame) {
      const keepAfter = sentFrame.timestamp - 100
      while (this.history.length > 0 && this.history[0].timestamp < keepAfter) {
        this.history.shift()
      }
    }
  }

  /** Advance all active tracks against the latest live video frame. */
  step(frame: GrayFrame, now: number): Array<TrackMeta & { box: NormalizedBox }> {
    const dt = this.lastTickAt > 0 ? clamp((now - this.lastTickAt) / 1000, 0.001, 0.1) : 1 / 60
    this.lastTickAt = now
    const smoothAlpha = 1 - Math.exp(-26 * dt)

    const output: Array<TrackMeta & { box: NormalizedBox }> = []
    for (const [key, track] of this.tracks) {
      if (now - track.lastConfirmedAt > MAX_STALE_MS) {
        this.tracks.delete(key)
        continue
      }

      if (track.tw >= 6 && track.th >= 6 && track.template.length === track.tw * track.th) {
        const curCx = track.box.cx * frame.width
        const curCy = track.box.cy * frame.height
        const radiusX = Math.max(12, Math.round(track.tw * 0.55))
        const radiusY = Math.max(12, Math.round(track.th * 0.55))
        const hit = searchTemplate(frame, track.template, track.tw, track.th, curCx, curCy, radiusX, radiusY)

        if (hit && hit.mad <= MAX_STEP_MAD) {
          track.box.cx = clamp(hit.cx / frame.width, 0, 1)
          track.box.cy = clamp(hit.cy / frame.height, 0, 1)
          track.lastGoodMatchAt = now
          track.missedFrames = 0

          // Gently adapt template only on very confident matches to prevent drift
          if (hit.mad <= 16) {
            const refreshed = extractTemplate(frame, track.box)
            if (refreshed && refreshed.tw === track.tw && refreshed.th === track.th) {
              const blend = 0.06
              for (let i = 0; i < track.template.length; i++) {
                track.template[i] = track.template[i] * (1 - blend) + refreshed.template[i] * blend
              }
            }
          }
        } else {
          track.missedFrames += 1
        }
      }

      if (track.missedFrames > MAX_MISSED_FRAMES) {
        continue
      }

      track.displayBox.cx += (track.box.cx - track.displayBox.cx) * smoothAlpha
      track.displayBox.cy += (track.box.cy - track.displayBox.cy) * smoothAlpha
      track.displayBox.w += (track.box.w - track.displayBox.w) * smoothAlpha
      track.displayBox.h += (track.box.h - track.displayBox.h) * smoothAlpha

      output.push({
        key: track.key,
        label: track.label,
        status: track.status,
        confidence: track.confidence,
        box: { ...track.displayBox },
      })
    }
    return output
  }

  clear(): void {
    this.tracks.clear()
    this.history = []
    this.lastTickAt = 0
  }
}
