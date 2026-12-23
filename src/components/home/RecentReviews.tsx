import { Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { GuideSection } from '@/components/guides/GuideSection'
import { StarDisplay } from '@/components/parking-reputation/StarDisplay'
import { shortLotName } from '@/lib/home-lots'
import type { RecentReview } from '@/lib/recent-reviews'

const INITIAL = 5

/** 최근 후기가 달린 주차장. 줄 전체가 상세페이지로 가는 링크다 */
export function RecentReviews({ reviews }: { reviews: RecentReview[] }) {
  const [open, setOpen] = useState(false)
  const list = useRef<HTMLUListElement>(null)
  // 더 보기 버튼은 사라지므로 새로 펼친 첫 후기로 읽던 자리를 옮긴다
  useEffect(() => {
    if (open) list.current?.querySelectorAll('a')[INITIAL]?.focus({ preventScroll: true })
  }, [open])
  if (reviews.length === 0) return null
  return (
    <GuideSection title="최근 다녀온 후기">
      <ul ref={list} className="m-0 -my-3.5 list-none divide-y divide-zinc-100 p-0">
        {(open ? reviews : reviews.slice(0, INITIAL)).map((review) => {
          const [, month, day] = review.date.split('-').map(Number)
          return (
            <li key={review.id}>
              <Link
                to="/wiki/$slug"
                params={{ slug: review.slug }}
                className="group flex flex-col py-3.5"
              >
                <span className="flex items-baseline justify-between gap-3">
                  <span className="truncate text-[17px] font-bold leading-[1.4] tracking-[-0.015em] text-ink group-hover:text-primary">
                    {shortLotName(review.lotName)}
                  </span>
                  <time
                    dateTime={review.date}
                    className="shrink-0 text-[14px] tabular-nums text-muted-foreground"
                  >
                    {month}월 {day}일
                  </time>
                </span>
                <span className="flex items-center gap-1.5 text-[14px] leading-[1.6] text-ink-2">
                  <StarDisplay score={review.score} />
                  <b className="tabular-nums text-ink">{review.score.toFixed(1)}</b>
                  <span className="sr-only">점</span>
                  <span className="truncate">{review.area}</span>
                </span>
                {review.comment && (
                  <span className="mt-0.5 line-clamp-2 text-[16px] leading-[1.5] text-ink">
                    {review.comment}
                  </span>
                )}
              </Link>
            </li>
          )
        })}
      </ul>
      {!open && reviews.length > INITIAL && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="min-h-12 cursor-pointer rounded-[10px] bg-zinc-100 px-4 text-[17px] font-bold text-ink hover:text-primary"
        >
          최근 후기 {reviews.length - INITIAL}개 더 보기
        </button>
      )}
    </GuideSection>
  )
}
