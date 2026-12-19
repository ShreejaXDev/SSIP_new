import type { LucideIcon } from 'lucide-react'
import { Clock } from 'lucide-react'
import type { ReactNode } from 'react'

export type ActivityItem = {
  id: string
  title: string
  subtitle?: string
  timestamp: string
  badge?: ReactNode
}

export function ActivityList({
  title,
  subtitle,
  items,
  emptyText = 'No recent activity recorded.',
  icon: Icon = Clock,
}: {
  title: string
  subtitle?: string
  items: ActivityItem[]
  emptyText?: string
  icon?: LucideIcon
}) {
  return (
    <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#1E293B]">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-[#64748B]">{subtitle}</p>}
        </div>
        <div className="rounded-xl border border-[#F8C8D1] bg-[#FDF2F4] p-2 text-[#800020]">
          <Icon className="size-4" />
        </div>
      </div>

      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[#E2E8F0] bg-[#FAF9F6] px-4 py-6 text-center text-xs text-[#64748B]">
          {emptyText}
        </p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((item) => (
            <li key={item.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#1E293B]">{item.title}</p>
                {item.subtitle && <p className="mt-0.5 truncate text-xs text-[#64748B]">{item.subtitle}</p>}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                {item.badge}
                <span className="text-[11px] text-[#94A3B8]">{item.timestamp}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
