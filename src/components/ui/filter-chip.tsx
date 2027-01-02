import type { ReactNode } from 'react'

/** 목록의 정렬·거르기 버튼 */
export function FilterChip({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`min-h-11 cursor-pointer rounded-full px-3.5 text-[14px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
        pressed ? 'bg-ink text-white' : 'bg-zinc-100 text-ink-2 hover:text-ink'
      }`}
    >
      {children}
    </button>
  )
}
