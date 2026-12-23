import { ReportButton } from '@/components/ReportDialog'
import type { UserReview } from '@/types/parking'
import { StarDisplay } from './StarDisplay'

/** 상세페이지의 후기 한 줄. 글이 없는 후기는 별점 줄만 남아 높이가 줄어든다 */
export function ReviewRow({
  review,
  lotId,
  onDelete,
}: {
  review: UserReview
  lotId: string
  onDelete?: () => void
}) {
  const { overall } = review.scores
  return (
    <li className="flex flex-col gap-1 py-2.5">
      <div className="flex min-h-11 items-center gap-3">
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-center gap-1.5">
            <StarDisplay score={overall} size="md" />
            <span className="sr-only">5점 만점에 </span>
            <span className="text-[17px] font-bold tabular-nums text-ink">
              {overall.toFixed(1)}
            </span>
          </span>
          <span className="truncate text-[14px] text-muted-foreground">
            {review.author.nickname} ·{' '}
            <time dateTime={review.createdAt.slice(0, 10)}>{review.createdAt.slice(0, 10)}</time>
          </span>
        </div>
        {review.isMine && onDelete ? (
          <button
            type="button"
            onClick={onDelete}
            className="min-h-11 shrink-0 cursor-pointer px-2 text-[14px] font-semibold text-red-700 hover:underline"
          >
            삭제하기
          </button>
        ) : (
          !review.isMine && (
            <ReportButton targetType="review" targetId={review.id} parkingLotId={lotId} />
          )
        )}
      </div>
      {review.comment && (
        <p className="m-0 whitespace-pre-line text-[17px] leading-[1.6] text-ink [overflow-wrap:anywhere]">
          {review.comment}
        </p>
      )}
      {review.sourceType && (
        <p className="m-0 text-[14px] text-muted-foreground">
          외부 출처 후기
          {review.sourceUrl && (
            <a
              href={review.sourceUrl}
              target="_blank"
              rel="nofollow noopener noreferrer"
              className="ml-1 inline-flex min-h-11 items-center px-1 text-primary underline"
            >
              원문 보기
            </a>
          )}
        </p>
      )}
    </li>
  )
}
