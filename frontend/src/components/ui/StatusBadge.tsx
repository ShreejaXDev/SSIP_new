import type { ReactNode } from 'react'

export type BadgeTone = 'maroon' | 'gold' | 'green' | 'amber' | 'red' | 'slate' | 'teal'

const badgeClasses: Record<BadgeTone, string> = {
  maroon: 'bg-[#FDF2F4] text-[#800020] border-[#F8C8D1]',
  gold: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]',
  green: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
  red: 'bg-rose-50 text-rose-700 border-rose-200',
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
  teal: 'bg-teal-50 text-teal-700 border-teal-200',
}

export function StatusBadge({
  tone = 'slate',
  children,
  dot = false,
  className = '',
}: {
  tone?: BadgeTone
  children: ReactNode
  dot?: boolean
  className?: string
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${badgeClasses[tone]} ${className}`}
    >
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  )
}

export function statusToneFor(value: string): BadgeTone {
  const v = value.toLowerCase()
  if (['active', 'present', 'manual_present', 'high', 'completed', 'report_generated', 'granted', 'enrolled'].includes(v)) return 'green'
  if (['moderate', 'attendance_collection', 'attendance_finalized', 'engagement_monitoring', 'upcoming', 'scheduled', 'consented_pending', 're_enrollment_required'].includes(v)) return 'amber'
  if (['inactive', 'absent', 'manual_absent', 'low', 'interrupted', 'revoked', 'denied', 'failed', 'consent_declined'].includes(v)) return 'red'
  if (['admin', 'hod'].includes(v)) return 'maroon'
  if (['faculty'].includes(v)) return 'gold'
  return 'slate'
}
