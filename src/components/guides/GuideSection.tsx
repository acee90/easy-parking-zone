import type { ReactNode } from 'react'

/**
 * 가이드 화면의 구역. 가이드에서는 글자를 다섯 단계만 쓴다:
 * 제목 28, 구역 제목 22, 소제목 18, 본문 17, 보조 14 (docs/exec-plans/mobile-redesign.plan.md 2단계)
 */
export function GuideSection({
  title,
  sub,
  children,
}: {
  title: string
  sub?: string
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-[22px] font-extrabold leading-[1.35] tracking-[-0.02em] text-ink">
          {title}
        </h2>
        {sub && <p className="m-0 text-[14px] leading-[1.5] text-muted-foreground">{sub}</p>}
      </div>
      {children}
    </section>
  )
}
