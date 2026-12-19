import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon?: LucideIcon
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#CBD5E1] bg-[#FAF9F6] px-6 py-12 text-center">
      {Icon && (
        <div className="mb-3 rounded-2xl border border-[#F8C8D1] bg-[#FDF2F4] p-3 text-[#800020]">
          <Icon className="size-6" />
        </div>
      )}
      <h3 className="text-base font-bold text-[#1E293B]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-[#64748B]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
