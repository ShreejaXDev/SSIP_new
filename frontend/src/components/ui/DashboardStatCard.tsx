import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export type StatTone = 'maroon' | 'crimson' | 'gold' | 'emerald' | 'amber' | 'rose' | 'slate'

const toneStyles: Record<StatTone, { iconBox: string; badge: string; accentBorder: string }> = {
  maroon: {
    iconBox: 'bg-[#FDF2F4] border-[#F8C8D1] text-[#800020]',
    badge: 'bg-[#FDF2F4] text-[#800020] border-[#F8C8D1]',
    accentBorder: 'hover:border-[#F8C8D1]',
  },
  crimson: {
    iconBox: 'bg-[#FDF2F4] border-[#F8C8D1] text-[#8B1E2D]',
    badge: 'bg-[#FDF2F4] text-[#8B1E2D] border-[#F8C8D1]',
    accentBorder: 'hover:border-[#F8C8D1]',
  },
  gold: {
    iconBox: 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]',
    badge: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]',
    accentBorder: 'hover:border-[#FDE68A]',
  },
  emerald: {
    iconBox: 'bg-emerald-50 border-emerald-200 text-emerald-700',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    accentBorder: 'hover:border-emerald-200',
  },
  amber: {
    iconBox: 'bg-amber-50 border-amber-200 text-amber-700',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    accentBorder: 'hover:border-amber-200',
  },
  rose: {
    iconBox: 'bg-rose-50 border-rose-200 text-rose-700',
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    accentBorder: 'hover:border-rose-200',
  },
  slate: {
    iconBox: 'bg-slate-100 border-slate-200 text-slate-700',
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    accentBorder: 'hover:border-slate-300',
  },
}

export function DashboardStatCard({
  label,
  value,
  subtext,
  icon: Icon,
  tone = 'maroon',
  badge,
  footer,
}: {
  label: string
  value: string | number
  subtext?: string
  icon: LucideIcon
  tone?: StatTone
  badge?: string
  footer?: ReactNode
}) {
  const s = toneStyles[tone]
  return (
    <div
      className={`rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs transition-all hover:shadow-sm ${s.accentBorder}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">{label}</p>
          <div className="mt-2 flex flex-wrap items-baseline gap-2">
            <span className="text-3xl font-extrabold tracking-tight text-[#1E293B]">{value}</span>
            {badge && (
              <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold ${s.badge}`}>
                {badge}
              </span>
            )}
          </div>
          {subtext && <p className="mt-1.5 text-xs font-medium text-[#64748B]">{subtext}</p>}
        </div>
        <div className={`shrink-0 rounded-xl border p-2.5 ${s.iconBox}`}>
          <Icon className="size-5" />
        </div>
      </div>
      {footer && <div className="mt-3.5 border-t border-slate-100 pt-2.5 text-xs text-[#64748B]">{footer}</div>}
    </div>
  )
}
