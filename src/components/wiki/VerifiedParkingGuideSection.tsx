import { ArrowUpRight, ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { SectionShell } from '@/components/wiki/SectionShell'
import { StayFeeTable } from '@/components/wiki/StayFeeTable'
import {
  estimateVerifiedFee,
  type VerifiedParkingGuide,
  verifiedGuidePath,
} from '@/lib/verified-parking-guides'

const DURATIONS = [30, 60, 120, 240, 360, 420]

export function VerifiedParkingGuideSection({ guide }: { guide: VerifiedParkingGuide }) {
  const [copyState, setCopyState] = useState('안내 링크 복사')
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`https://easy-parking.xyz${verifiedGuidePath(guide)}`)
      setCopyState('링크를 복사했습니다')
    } catch {
      setCopyState('주소창의 링크를 복사해 주세요')
    }
  }

  const rows = DURATIONS.flatMap((minutes) => {
    const fee = estimateVerifiedFee(guide, minutes)
    return fee == null
      ? []
      : [{ label: minutes < 60 ? `${minutes}분` : `${minutes / 60}시간`, fee }]
  })

  const folded = [{ title: '공식 안내 요약', text: guide.summary }, ...guide.decisions]

  return (
    <>
      {rows.length > 0 && !guide.pricing.isFree && (
        <SectionShell title="머무는 시간별 요금" tinted>
          <StayFeeTable caption="머무는 시간별 할인 전 예상 요금" rows={rows} />
          <p className="m-0 mt-3 text-[14px] leading-[1.6] text-muted-foreground">
            같은 날 입출차, 할인 전 예상 금액입니다. 할인과 운영일에 따라 달라질 수 있습니다.
            {guide.estimateBasis && ` ${guide.estimateBasis}`}
          </p>
        </SectionShell>
      )}
      <section
        id="visit-guide"
        aria-labelledby="visit-guide-title"
        className="flex scroll-mt-16 flex-col"
      >
        <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-2.5 gap-y-1">
          <h2
            id="visit-guide-title"
            className="m-0 text-[20px] font-extrabold leading-[1.35] tracking-[-0.015em] text-ink"
          >
            공식 주차 안내
          </h2>
          <span className="text-[14px] tabular-nums text-muted-foreground">
            <time dateTime={guide.checkedAt}>{guide.checkedAt}</time> 확인
          </span>
        </div>
        <div className="divide-y divide-zinc-100">
          {folded.map((item) => (
            <details key={item.title} className="group">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-2.5 text-[17px] font-semibold leading-[1.45] text-ink [&::-webkit-details-marker]:hidden">
                {item.title}
                <ChevronDown
                  aria-hidden="true"
                  className="size-5 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
                />
              </summary>
              <p className="m-0 pb-3.5 leading-relaxed text-ink-2">{item.text}</p>
            </details>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-x-5 text-[14px]">
          <a
            href={guide.source.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center text-primary underline underline-offset-4"
          >
            {guide.source.label}
            <ArrowUpRight aria-hidden="true" className="ml-0.5 size-4" />
          </a>
          <button
            type="button"
            onClick={copyLink}
            className="min-h-11 cursor-pointer text-primary underline underline-offset-4"
            aria-live="polite"
          >
            {copyState}
          </button>
        </div>
      </section>
    </>
  )
}
