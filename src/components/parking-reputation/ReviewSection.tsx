import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { deleteReview, fetchUserReviews } from '@/server/reviews'
import type { UserReview } from '@/types/parking'
import { Carousel, CarouselArrows, CarouselProvider, CarouselSlide } from './Carousel'
import { ReviewRow } from './ReviewRow'
import { SectionTitle } from './SectionTitle'
import { UserReviewCard } from './UserReviewCard'

const CAROUSEL_LIMIT = 7
const LIST_LIMIT = 3

interface ReviewSectionProps {
  lotId: string
  count: number
  initialReviews?: UserReview[]
  showTitle?: boolean
  className?: string
  onRefreshCount?: () => void
  viewAllSlug?: string
  /** 외부에서 변경 시 다시 불러오기 위한 트리거 (WriteReviewSection 제출 후 증가) */
  refreshKey?: number
  /** 흰 배경 컨텍스트에서 카드 테두리 표시 */
  bordered?: boolean
  /** 상세페이지: 카드 대신 세로 목록으로 그린다 */
  list?: boolean
}

export function ReviewSection({
  lotId,
  count,
  initialReviews,
  showTitle = true,
  className,
  onRefreshCount,
  viewAllSlug,
  refreshKey = 0,
  bordered,
  list = false,
}: ReviewSectionProps) {
  const [reviews, setReviews] = useState<UserReview[]>(initialReviews ?? [])

  useEffect(() => {
    if (refreshKey === 0 && initialReviews !== undefined) {
      setReviews(initialReviews)
      return
    }
    fetchUserReviews({ data: { parkingLotId: lotId } })
      .then(setReviews)
      .catch(() => setReviews([]))
  }, [lotId, initialReviews, refreshKey])

  const handleDelete = (reviewId: number) => {
    deleteReview({ data: { reviewId } })
      .then(() => fetchUserReviews({ data: { parkingLotId: lotId } }))
      .then((next) => {
        setReviews(next)
        onRefreshCount?.()
      })
      .catch(() => {})
  }

  if (list) {
    if (reviews.length === 0) return null
    return (
      <section className={className}>
        <h2 className="m-0 flex items-baseline gap-1.5 text-[20px] font-extrabold leading-[1.35] tracking-[-0.015em] text-ink">
          이용자 후기
          <span className="text-[14px] font-bold tabular-nums text-muted-foreground">{count}</span>
        </h2>
        <ul className="m-0 list-none divide-y divide-zinc-100 p-0">
          {reviews.slice(0, LIST_LIMIT).map((review) => (
            <ReviewRow
              key={review.id}
              review={review}
              lotId={lotId}
              onDelete={review.isMine ? () => handleDelete(review.id) : undefined}
            />
          ))}
        </ul>
        {viewAllSlug && count > LIST_LIMIT && (
          <Link
            to="/wiki/$slug/reviews"
            params={{ slug: viewAllSlug }}
            className="inline-flex min-h-11 items-center gap-0.5 text-[14px] font-semibold text-primary hover:underline"
          >
            후기 {count}건 모두 보기
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>
        )}
      </section>
    )
  }

  const visibleReviews = reviews.slice(0, CAROUSEL_LIMIT)
  const hasMore = reviews.length > CAROUSEL_LIMIT || count > CAROUSEL_LIMIT

  return (
    <section className={className}>
      <CarouselProvider>
        {showTitle && (
          <SectionTitle
            title="리뷰"
            count={count}
            viewAll={hasMore && viewAllSlug ? { slug: viewAllSlug, tab: 'reviews' } : undefined}
            actions={<CarouselArrows />}
          />
        )}

        {visibleReviews.length > 0 ? (
          <Carousel>
            {visibleReviews.map((review) => (
              <CarouselSlide key={review.id} size="review">
                <UserReviewCard
                  review={review}
                  lotId={lotId}
                  bordered={bordered}
                  onDelete={review.isMine ? () => handleDelete(review.id) : undefined}
                />
              </CarouselSlide>
            ))}
          </Carousel>
        ) : (
          <p className="py-6 text-center text-xs text-muted-foreground">
            아직 리뷰가 없습니다. 첫 리뷰를 남겨보세요!
          </p>
        )}
      </CarouselProvider>
    </section>
  )
}
