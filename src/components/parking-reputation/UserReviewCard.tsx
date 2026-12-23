import { User } from 'lucide-react'
import { ReportButton } from '@/components/ReportDialog'
import type { UserReview } from '@/types/parking'
import { StarDisplay } from './StarDisplay'

export function UserReviewCard({
  review,
  lotId,
  onDelete,
  bordered,
}: {
  review: UserReview
  lotId: string
  onDelete?: () => void
  /** 흰 배경 컨텍스트(지도 패널 등)에서 카드 경계를 위해 테두리 표시 */
  bordered?: boolean
}) {
  return (
    <div
      className={`flex h-full w-full flex-col rounded-[10px] bg-white p-4 ${bordered ? 'border border-zinc-200' : ''}`}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="shrink-0">
            {review.author.profileImage ? (
              <img
                src={review.author.profileImage}
                alt=""
                className="size-10 rounded-full border object-cover"
              />
            ) : (
              <div className="flex size-10 items-center justify-center rounded-full bg-zinc-100 text-zinc-400">
                <User className="size-6" />
              </div>
            )}
          </div>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-[17px] font-bold text-zinc-900">
              {review.author.nickname}
            </span>
            <div className="flex flex-wrap items-center gap-x-2">
              <StarDisplay score={review.scores.overall} />
              <span className="whitespace-nowrap text-[14px] text-muted-foreground">
                {review.createdAt.slice(0, 10)}
              </span>
            </div>
          </div>
        </div>
        {!review.isMine && (
          <ReportButton targetType="review" targetId={review.id} parkingLotId={lotId} />
        )}
      </div>

      {review.comment && (
        <p className="flex-1 whitespace-pre-line text-[17px] leading-[1.6] text-ink [overflow-wrap:anywhere]">
          {review.comment}
        </p>
      )}

      {review.sourceType && (
        <p className="mt-2 text-[14px] text-muted-foreground">
          외부 출처 후기
          {review.sourceUrl && (
            <a
              href={review.sourceUrl}
              target="_blank"
              rel="nofollow noopener noreferrer"
              className="ml-2 text-primary underline"
            >
              원문 보기
            </a>
          )}
        </p>
      )}

      {review.isMine && onDelete && (
        <div className="mt-4 flex items-center justify-end border-t pt-3">
          <button
            type="button"
            onClick={onDelete}
            className="min-h-11 cursor-pointer text-[14px] font-semibold text-red-700 hover:underline"
          >
            삭제하기
          </button>
        </div>
      )}
    </div>
  )
}
