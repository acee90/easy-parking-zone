import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { GuideDotMap } from '@/components/guides/GuideDotMap'
import type { EditorialGuide } from '@/lib/editorial-guides'
import { getVerifiedParkingGuide } from '@/lib/verified-parking-guides'

/** 핵심 사실의 출처. 운영기관 공식 안내로 확인한 주차장이면 공식 안내, 아니면 공공데이터 */
export function getGuideFactSource(guide: EditorialGuide): '공식 안내' | '공공데이터' {
  return getVerifiedParkingGuide(guide.keyFact.lotId) ? '공식 안내' : '공공데이터'
}

/** '2026-12-21' → '2026년 12월 21일' */
export function formatKoreanDate(raw: string): string {
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return raw
  return `${m[1]}년 ${Number(m[2])}월 ${Number(m[3])}일`
}

/**
 * 에디토리얼 가이드 한 줄. /guides 목록은 분포 그림(dots)을 함께 보여 주고, 홈은 글만 쓴다.
 * 행 전체가 링크이고, 링크 이름은 목적지명만 읽히게 한다.
 */
export function GuideRow({ guide, dots }: { guide: EditorialGuide; dots?: [number, number][] }) {
  const titleId = `guide-${guide.slug}-title`
  const factId = `guide-${guide.slug}-fact`
  return (
    <li>
      <Link
        to="/guides/$slug"
        params={{ slug: guide.slug }}
        aria-labelledby={titleId}
        aria-describedby={factId}
        className="group flex items-center gap-4 rounded-md py-4 break-keep [overflow-wrap:anywhere]"
      >
        {dots && <GuideDotMap dots={dots} />}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3
            id={titleId}
            className="m-0 text-[18px] font-extrabold leading-[1.35] text-ink transition-colors group-hover:text-primary"
          >
            {guide.destinationName}
            <span className="sr-only"> 주차 가이드</span>
          </h3>
          <p className="m-0 text-[14px] leading-[1.5] text-muted-foreground">{guide.topic}</p>
          <p
            id={factId}
            className="m-0 text-[17px] font-semibold leading-[1.4] text-ink tabular-nums"
          >
            {guide.keyFact.text}
            <span className="ml-1.5 text-[14px] font-normal text-muted-foreground">
              {getGuideFactSource(guide)}
            </span>
          </p>
        </div>
        <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-primary" />
      </Link>
    </li>
  )
}
