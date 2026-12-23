import type { ReactNode } from 'react'

/** 흰 시트 안의 구역. 카드를 씌우지 않고 제목과 여백으로만 나눈다 (docs/design-docs/surface-rules.md) */
export function SectionShell({
  title,
  sub,
  note,
  tinted = false,
  children,
}: {
  title: string
  /** 제목 오른쪽 끝에 붙는 짧은 수치·범위 설명 */
  sub?: string
  /** 제목 아래 한 줄 안내 */
  note?: string
  /** 옅은 바탕을 깔아 앞뒤 글 구역과 구분한다. 한 화면에 한 곳만 쓴다 */
  tinted?: boolean
  children: ReactNode
}) {
  return (
    <section className={`flex flex-col ${tinted ? 'bg-blue-50/60' : ''}`}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-2.5 gap-y-1">
        <h2 className="m-0 text-[20px] font-extrabold leading-[1.35] tracking-[-0.015em] text-ink">
          {title}
        </h2>
        {sub && <span className="text-[14px] tabular-nums text-muted-foreground">{sub}</span>}
      </div>
      {note && <p className="-mt-1.5 mb-3 text-[14px] text-muted-foreground">{note}</p>}
      {children}
    </section>
  )
}
