import { Car, Footprints, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { GuideLotLink } from '@/components/guides/GuideLotLink'
import { pickAnchor } from '@/components/guides/GuideQuickPicks'
import { WikiMiniMap } from '@/components/WikiMiniMap'
import type { EditorialGuidePick } from '@/lib/editorial-guides'
import { guideHourlyFee } from '@/lib/guide-fees'
import { isStreetParking } from '@/lib/near/hourly-fee'
import { getVerifiedParkingGuide } from '@/lib/verified-parking-guides'
import type { DestinationLot } from '@/types/parking'

function sourceLabel({ lot }: DestinationLot): string {
  if (getVerifiedParkingGuide(lot.id)) return '공식 안내'
  return lot.difficulty.reviewCount > 0 ? '공공데이터 · 후기' : '공공데이터'
}

/** 상황별 추천의 자세한 설명 */
export function GuidePickList({
  picks,
  lots,
}: {
  picks: EditorialGuidePick[]
  lots: Map<string, DestinationLot>
}) {
  // 로드뷰는 무거워 한 번에 하나만, 눌렀을 때만 불러온다
  const [openId, setOpenId] = useState<string | null>(null)
  return (
    <ol className="m-0 flex list-none flex-col divide-y divide-zinc-100 p-0">
      {picks.map((pick) => {
        const dl = lots.get(pick.lotId)
        const fee = dl ? guideHourlyFee(dl) : null
        const open = openId === pick.lotId
        const name = dl?.lot.name ?? pick.lotName
        const type = dl && (isStreetParking(dl.lot) ? '노상' : dl.lot.type)
        return (
          <li
            key={pick.lotId}
            id={pickAnchor(pick.lotId)}
            className="flex scroll-mt-4 flex-col gap-3 py-6 first:pt-0 last:pb-0"
          >
            <div className="flex flex-col gap-1.5">
              <span className="w-fit rounded-md bg-accent-tint px-2 py-0.5 text-[14px] font-bold text-accent-ink">
                {pick.badge}
              </span>
              <GuideLotLink id={pick.lotId} name={name} />
              {dl && fee && (
                <>
                  <p className="m-0 flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
                    {fee.fee !== null && fee.fee > 0 && (
                      <span className="text-[14px] text-muted-foreground">1시간</span>
                    )}
                    <strong
                      className={
                        fee.fee === null
                          ? 'text-[18px] font-bold text-ink-2'
                          : 'text-[22px] font-extrabold leading-[1.3] text-ink'
                      }
                    >
                      {fee.text}
                    </strong>
                    {fee.fee === null && fee.detail && (
                      <span className="text-[14px] text-muted-foreground">{fee.detail}</span>
                    )}
                  </p>
                  <p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] tabular-nums text-ink-2">
                    <span className="inline-flex items-center gap-1">
                      <Footprints aria-hidden="true" className="size-4 text-muted-foreground" />
                      도보 {dl.walkMinutes}분 · {dl.distanceM}m
                    </span>
                    {(type || dl.lot.totalSpaces > 0) && (
                      <span className="inline-flex items-center gap-1">
                        <Car aria-hidden="true" className="size-4 text-muted-foreground" />
                        {[
                          type,
                          dl.lot.totalSpaces > 0
                            ? `${dl.lot.totalSpaces.toLocaleString('ko-KR')}면`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    )}
                    <span className="text-muted-foreground">{sourceLabel(dl)}</span>
                  </p>
                </>
              )}
            </div>

            <p className="m-0 text-[17px] leading-[1.7] text-ink-2">{pick.reason}</p>
            {pick.caution && (
              <p className="m-0 flex gap-2.5 rounded-lg bg-warn-tint px-3.5 py-3 text-[17px] leading-[1.6] text-ink">
                <TriangleAlert aria-hidden="true" className="mt-1 size-5 shrink-0 text-warn" />
                <span>
                  <span className="sr-only">주의: </span>
                  {pick.caution}
                </span>
              </p>
            )}
            {dl && (
              <>
                <button
                  type="button"
                  aria-expanded={open}
                  aria-label={`${name} 주변 로드뷰 ${open ? '닫기' : '보기'}`}
                  onClick={() => setOpenId(open ? null : pick.lotId)}
                  className="min-h-11 w-fit cursor-pointer rounded-full bg-zinc-100 px-4 text-[14px] font-semibold text-ink transition-colors hover:text-primary"
                >
                  주변 로드뷰 {open ? '닫기' : '보기'}
                </button>
                {open && <WikiMiniMap lat={dl.lot.lat} lng={dl.lot.lng} name={name} roadviewOnly />}
              </>
            )}
          </li>
        )
      })}
    </ol>
  )
}
