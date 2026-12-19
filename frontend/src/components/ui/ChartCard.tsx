import type { ReactNode } from 'react'

export function ChartCard({
  title,
  subtitle,
  action,
  children,
  empty,
  emptyMessage = 'No data recorded yet for this chart.',
  className = '',
}: {
  title: string
  subtitle?: string
  action?: ReactNode
  children: ReactNode
  empty?: boolean
  emptyMessage?: string
  className?: string
}) {
  return (
    <section className={`rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs ${className}`}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#1E293B]">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-[#64748B]">{subtitle}</p>}
        </div>
        {action}
      </div>
      {empty ? (
        <div className="grid min-h-52 place-items-center rounded-xl border border-dashed border-[#E2E8F0] bg-[#FAF9F6] p-6 text-center text-sm text-[#64748B]">
          {emptyMessage}
        </div>
      ) : (
        children
      )}
    </section>
  )
}
