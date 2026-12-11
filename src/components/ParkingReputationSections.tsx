import { useCallback, useEffect, useState } from 'react'
import { fetchTabCounts } from '@/server/parking'
import type { UserReview } from '@/types/parking'
import { ReviewSection } from './parking-reputation/ReviewSection'
import { WriteReviewSection } from './parking-reputation/WriteReviewSection'

interface ParkingReputationSectionsProps {
  lotId: string
  expanded?: boolean
  initialReviews?: UserReview[]
  initialTabCounts?: { reviews: number }
  /** 전체 보기 라우팅용 slug. 미지정 시 "전체 보기" 링크 미노출 */
  viewAllSlug?: string
  /** 흰 배경 컨텍스트(지도 패널/바텀시트)에서 카드 테두리 표시 */
  bordered?: boolean
  /**
   * expanded 모드에서 렌더할 섹션과 순서. 미지정 시 전부 렌더한다.
   * 상세페이지가 이용자 후기와 웹 글 사이에 다른 블록(AI 요약·요금 계산 등)을
   * 끼워 넣을 수 있도록 쪼갤 수 있게 열어둔 것이다.
   */
  sections?: ExpandedSection[]
  /**
   * 지도 패널·바텀시트용 (D-3). 호출부가 개수를 받아 오는 동안(false)은 섹션을 그리지 않고,
   * 받은 뒤 리뷰·영상·글이 모두 0이면 「없습니다」 세 줄 대신 한 줄 안내 + 작성 폼으로 접는다.
   * 미지정이면 예전처럼 항상 전부 그린다.
   */
  countsReady?: boolean
}

export type ExpandedSection = 'reviews' | 'write'

const ALL_SECTIONS: ExpandedSection[] = ['reviews', 'write']

export function ParkingReputationSections({
  lotId,
  expanded,
  initialReviews,
  initialTabCounts,
  viewAllSlug,
  bordered,
  sections,
  countsReady,
}: ParkingReputationSectionsProps) {
  const [counts, setCounts] = useState(initialTabCounts ?? { reviews: 0 })
  const [reviewRefreshKey, setReviewRefreshKey] = useState(0)

  const refreshCounts = useCallback(() => {
    fetchTabCounts({ data: { parkingLotId: lotId } })
      .then(setCounts)
      .catch(() => {})
  }, [lotId])

  const handleReviewSubmitted = useCallback(() => {
    setReviewRefreshKey((k) => k + 1)
    refreshCounts()
  }, [refreshCounts])

  useEffect(() => {
    setCounts(initialTabCounts ?? { reviews: 0 })

    if (initialTabCounts === undefined) {
      refreshCounts()
    }
  }, [initialTabCounts, refreshCounts])

  if (expanded) {
    if (countsReady !== undefined && !sections) {
      if (!countsReady) return null
      // 호출부 개수와 내부 개수(리뷰 등록 후 갱신)가 모두 0일 때만 접는다 — 개수가 바뀐 첫 렌더에
      // 내부 state 가 아직 옛 값이어도 접힌 화면이 한 번 번쩍이지 않는다
      const isEmpty = [initialTabCounts ?? counts, counts].every((c) => c.reviews === 0)
      if (isEmpty) {
        return (
          <div className="space-y-4 pt-1">
            <p className="text-sm text-muted-foreground">아직 이용자 리뷰가 없어요.</p>
            <WriteReviewSection lotId={lotId} onSubmitted={handleReviewSubmitted} />
          </div>
        )
      }
    }

    const visible = sections ?? ALL_SECTIONS
    // `sections` 에 준 **순서대로** 그린다. 예전에는 컴포넌트 안에 순서가 박혀 있어
    // 호출부에서 바꿀 수 없었다 — 후기 작성이 목록보다 먼저 나와야 하는 화면이 있다.
    const render = {
      reviews: (
        <ReviewSection
          key="reviews"
          lotId={lotId}
          count={counts.reviews}
          initialReviews={initialReviews}
          onRefreshCount={refreshCounts}
          viewAllSlug={viewAllSlug}
          refreshKey={reviewRefreshKey}
          bordered={bordered}
        />
      ),
      write: <WriteReviewSection key="write" lotId={lotId} onSubmitted={handleReviewSubmitted} />,
    } as const

    return <div className="space-y-8 pt-1">{visible.map((k) => render[k])}</div>
  }

  return (
    <div className="border-t py-3">
      <ReviewSection
        lotId={lotId}
        count={counts.reviews}
        initialReviews={initialReviews}
        onRefreshCount={refreshCounts}
        refreshKey={reviewRefreshKey}
        bordered={bordered}
        viewAllSlug={viewAllSlug}
      />
    </div>
  )
}
