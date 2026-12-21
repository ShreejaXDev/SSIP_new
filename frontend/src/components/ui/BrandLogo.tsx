import { Link } from 'react-router-dom'

export function BrandLogo({
  to = '/',
  subtitle = 'Academic Analytics',
  compact = false,
  onClick,
}: {
  to?: string
  subtitle?: string
  compact?: boolean
  onClick?: () => void
}) {
  return (
    <Link to={to} onClick={onClick} className="inline-flex items-center gap-3 group">
      <img
        src="/logo.png"
        alt="VargDarpan Logo"
        width={compact ? 36 : 40}
        height={compact ? 36 : 40}
        decoding="async"
        className={`${compact ? 'size-9' : 'size-10'} rounded-xl border border-[#E2E8F0] bg-white object-contain p-0.5 shadow-xs transition-transform group-hover:scale-105`}
      />
      <div className="min-w-0">
        <div className="flex items-baseline gap-1.5">
          <span className="font-academic text-lg font-extrabold tracking-tight text-[#800020]">વર્ગ</span>
          <span className="text-lg font-black tracking-tight text-[#8B1E2D]">Darpan</span>
          <span className="rounded bg-[#FDF2F4] px-1.5 py-0.5 text-[10px] font-bold text-[#800020] border border-[#F8C8D1]">
            2.0
          </span>
        </div>
        {subtitle && (
          <p className="truncate text-[11px] font-medium tracking-tight text-[#64748B]">{subtitle}</p>
        )}
      </div>
    </Link>
  )
}
