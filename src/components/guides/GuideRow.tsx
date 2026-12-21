import { Link } from '@tanstack/react-router'
import { ArrowUpRight } from 'lucide-react'
import { type EditorialGuide, GUIDE_INDEX_LASTMOD } from '@/lib/editorial-guides'

/** '2026-12-21' → '2026년 12월 21일' */
export function formatKoreanDate(raw: string): string {
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return raw
  return `${m[1]}년 ${Number(m[2])}월 ${Number(m[3])}일`
}

/**
 * 에디토리얼 가이드 한 줄 — /guides 목록과 홈 섹션이 같은 모양을 쓴다.
 *
 * 행 전체가 링크다. 「가이드 보기」 같은 별도 CTA 문구를 두지 않고, 표면 규칙 §3대로
 * 제목 색 전환 + ArrowUpRight 페이드인으로 누를 수 있음을 알린다.
 * 링크의 접근 가능한 이름은 목적지명만, 요약은 설명(aria-describedby)으로 붙여
 * 스크린리더가 행마다 본문 전체를 이름으로 읽지 않게 한다.
 */
export function GuideRow({
  guide,
  variant = 'full',
}: {
  guide: EditorialGuide
  /** compact: 홈 섹션용. 초보 참고와 메타 줄을 뺀다 */
  variant?: 'full' | 'compact'
}) {
  const titleId = `guide-${guide.slug}-title`
  const summaryId = `guide-${guide.slug}-summary`
  const showUpdated = guide.updatedAt !== GUIDE_INDEX_LASTMOD

  return (
    <li>
      <Link
        to="/guides/$slug"
        params={{ slug: guide.slug }}
        aria-labelledby={titleId}
        aria-describedby={summaryId}
        className="group -mx-2 flex gap-3 rounded-md px-2 py-4 break-keep [overflow-wrap:anywhere]"
      >
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-col gap-0.5">
            <h3
              id={titleId}
              className="m-0 text-[18px] font-extrabold leading-snug tracking-[-0.01em] text-ink transition-colors group-hover:text-primary"
            >
              {guide.destinationName}
              <span className="sr-only"> 주차 가이드</span>
            </h3>
            <p className="m-0 text-[13.5px] font-semibold text-muted-foreground">{guide.topic}</p>
          </div>
          <p id={summaryId} className="m-0 text-[15px] leading-[1.65] text-ink-2">
            {guide.summary}
          </p>
          {variant === 'full' && (
            <>
              <p className="m-0 flex gap-2 text-[14px] leading-[1.6] text-ink">
                <span className="mt-px h-fit shrink-0 rounded bg-accent-tint px-1.5 py-px text-[12px] font-bold text-accent-ink">
                  초보 참고
                </span>
                <span>{guide.beginnerNote}</span>
              </p>
              <p className="m-0 text-[13px] tabular-nums text-muted-foreground">
                주차장 {guide.picks.length}곳 추천 · {guide.comparisonLotIds.length}곳 요금 비교
                {showUpdated && (
                  <>
                    {' · '}
                    <time dateTime={guide.updatedAt}>{formatKoreanDate(guide.updatedAt)}</time> 갱신
                  </>
                )}
              </p>
            </>
          )}
        </div>
        <ArrowUpRight
          aria-hidden="true"
          className="mt-1 size-5 shrink-0 text-primary opacity-0 transition-opacity duration-200 ease-out group-hover:opacity-100 group-focus-visible:opacity-100"
        />
      </Link>
    </li>
  )
}
