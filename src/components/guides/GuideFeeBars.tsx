import { GuideLotLink } from '@/components/guides/GuideLotLink'
import { feeAnchor } from '@/components/guides/GuideQuickPicks'
import { GUIDE_HOURS, guideHourlyFee, splitFeeRows } from '@/lib/guide-fees'
import { getVerifiedParkingGuide } from '@/lib/verified-parking-guides'
import type { DestinationLot } from '@/types/parking'

/** 머무는 시간이 길수록 진해지는 한 색 */
const BAR_COLORS = ['bg-blue-400', 'bg-blue-600', 'bg-blue-800']

function FeeSource({ dl }: { dl: DestinationLot }) {
  const verified = getVerifiedParkingGuide(dl.lot.id)
  if (!verified) return <>공공데이터</>
  return (
    <>
      <a
        href={verified.source.url}
        rel="noopener noreferrer"
        className="-my-3 inline-flex min-h-11 items-center font-semibold text-primary hover:underline"
      >
        공식 안내
      </a>{' '}
      <time dateTime={verified.checkedAt}>{verified.checkedAt}</time> 확인
    </>
  )
}

/** 1·2·4시간 요금 막대. 모든 주차장이 같은 눈금을 써서 길이로 바로 견줄 수 있다 */
export function GuideFeeBars({ lots }: { lots: DestinationLot[] }) {
  const { rows, unknown } = splitFeeRows(lots)
  const max = Math.max(1, ...rows.flatMap((r) => r.fees.map((f) => f ?? 0)))
  return (
    <>
      <ul className="m-0 flex list-none flex-col divide-y divide-zinc-100 p-0">
        {rows.map(({ dl, fees }) => (
          <li
            key={dl.lot.id}
            id={feeAnchor(dl.lot.id)}
            className="flex scroll-mt-4 flex-col gap-2 py-4 first:pt-0"
          >
            <GuideLotLink id={dl.lot.id} name={dl.lot.name} />
            <dl className="m-0 flex flex-col gap-1 text-[14px] tabular-nums">
              {GUIDE_HOURS.map((h, i) => {
                const fee = fees[i]
                return (
                  <div key={h} className="flex items-center gap-2">
                    <dt className="w-10 shrink-0 text-ink-2">{h}시간</dt>
                    <dd className="m-0 flex min-w-0 flex-1 items-center gap-2">
                      {fee !== null && fee > 0 && (
                        <span
                          aria-hidden="true"
                          className={`h-2.5 min-w-1 shrink-0 rounded-r-[4px] ${BAR_COLORS[i]}`}
                          style={{ width: `calc((100% - 76px) * ${(fee / max).toFixed(4)})` }}
                        />
                      )}
                      <span className="whitespace-nowrap font-bold text-ink">
                        {fee === null
                          ? '요금 정보 없음'
                          : fee === 0
                            ? '0원'
                            : `${fee.toLocaleString('ko-KR')}원`}
                      </span>
                    </dd>
                  </div>
                )
              })}
            </dl>
            <p className="m-0 text-[14px] tabular-nums text-muted-foreground">
              도보 {dl.walkMinutes}분 · {dl.distanceM}m · <FeeSource dl={dl} />
            </p>
          </li>
        ))}
        {unknown.map((dl) => {
          const { text, detail } = guideHourlyFee(dl)
          return (
            <li key={dl.lot.id} className="flex flex-col gap-1 py-4 first:pt-0">
              <GuideLotLink id={dl.lot.id} name={dl.lot.name} />
              <p className="m-0 text-[14px] font-semibold tabular-nums text-ink-2">
                {[text, detail].filter(Boolean).join(' · ')}
              </p>
              <p className="m-0 text-[14px] tabular-nums text-muted-foreground">
                도보 {dl.walkMinutes}분 · {dl.distanceM}m · <FeeSource dl={dl} />
              </p>
            </li>
          )
        })}
      </ul>
      <p className="m-0 text-[14px] leading-[1.6] text-muted-foreground">
        구매·영화·공영 감면 할인을 받기 전 요금이고, 거리는 직선거리입니다. 운영시간이 짧은 곳은
        오래 세울 수 없으니 상세페이지에서 확인하세요. 「무료 표기」는 공공데이터의 내용일 뿐이라
        이용 조건을 현장에서 확인해야 합니다.
      </p>
    </>
  )
}
