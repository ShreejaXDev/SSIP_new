import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export function PageHeader({
  eyebrow,
  eyebrowIcon: EyebrowIcon,
  title,
  detail,
  actions,
}: {
  eyebrow?: string
  eyebrowIcon?: LucideIcon
  title: string
  detail: string
  actions?: ReactNode
}) {
  return (
    <div className="mb-7 flex flex-col justify-between gap-4 border-b border-[#E2E8F0] pb-5 sm:flex-row sm:items-end">
      <div>
        {eyebrow && (
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-[#F8C8D1] bg-[#FDF2F4] px-3 py-1 text-[11px] font-bold tracking-wide text-[#800020]">
            {EyebrowIcon && <EyebrowIcon className="size-3.5" />}
            <span>{eyebrow}</span>
          </div>
        )}
        <h1 className="font-academic text-2xl font-bold tracking-tight text-[#1E293B] sm:text-3xl">{title}</h1>
        <p className="mt-1.5 max-w-2xl text-sm text-[#64748B]">{detail}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
    </div>
  )
}
