import type { ReactNode } from 'react'

export function FormSection({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-[#FAF9F6] p-4">
      <div className="mb-3">
        <h3 className="text-sm font-bold text-[#1E293B]">{title}</h3>
        {description && <p className="mt-0.5 text-xs text-[#64748B]">{description}</p>}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </div>
  )
}
