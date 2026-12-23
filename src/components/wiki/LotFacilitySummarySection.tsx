import { SectionShell } from '@/components/wiki/SectionShell'
import { formatLotPricing } from '@/lib/free-parking'
import type { FieldSources } from '@/lib/lot-field-groups'
import { formatTimeRange } from '@/lib/parking-display'
import type { VerifiedParkingGuide } from '@/lib/verified-parking-guides'
import type { ParkingLot } from '@/types/parking'

interface FacilityRow {
  label: string
  value: string
  detail?: string
}

function cleanText(raw: string | undefined | null): string | null {
  const trimmed = raw?.trim()
  if (!trimmed || trimmed === 'null' || trimmed === '-') return null
  return trimmed
}

function structureSummary(lot: ParkingLot): { value: string; detail?: string } | null {
  const typeLabel = cleanText(lot.type)
  if (!typeLabel) return null

  const spaces = lot.totalSpaces
  let detail: string | undefined
  if (typeLabel === '노상') {
    detail = '도로변 구획 주차 방식이라 피크 시간 대기나 평행주차가 필요할 수 있습니다.'
  } else if (typeLabel === '노외' && spaces >= 100) {
    detail = `${spaces.toLocaleString('ko-KR')}면 규모의 대형 노외 주차장입니다.`
  } else if (typeLabel === '노외' && spaces > 0 && spaces < 30) {
    detail = `${spaces.toLocaleString('ko-KR')}면 소규모 노외 주차장이라 주말·피크 타임 혼잡에 유의하세요.`
  } else if (typeLabel === '부설') {
    detail = '건물 부설 주차장이므로 외부 개방 여부와 매장 할인 조건을 미리 확인하세요.'
  } else if (spaces > 0) {
    detail = `총 ${spaces.toLocaleString('ko-KR')}면 규모로 등록되어 있습니다.`
  }

  return { value: `${typeLabel} 주차장`, detail }
}

function hoursDetail(hours: ParkingLot['operatingHours']): string | null {
  const parts = [
    ['평일', formatTimeRange(hours.weekday)],
    ['토요일', formatTimeRange(hours.saturday)],
    ['일·공휴일', formatTimeRange(hours.holiday)],
  ]
    .filter((entry): entry is [string, string] => Boolean(entry[1]))
    .map(([day, range]) => `${day} ${range}`)

  return parts.length > 0 ? parts.join(' · ') : null
}

function sourceSummary(
  verifiedGuide: VerifiedParkingGuide | undefined,
  fieldSources: FieldSources | undefined,
): { value: string; detail?: string } {
  if (verifiedGuide) {
    return {
      value: `운영기관 공식 안내 (${verifiedGuide.checkedAt} 확인)`,
      detail: verifiedGuide.source.label,
    }
  }
  const hasUserEdit = Boolean(fieldSources && Object.values(fieldSources).includes('user'))
  if (hasUserEdit) {
    return {
      value: '공공데이터 · 이용자 제보 반영',
      detail: '일부 항목은 이용자 제보로 보완되었으며 실제 현장 안내를 우선 확인하세요.',
    }
  }
  return {
    value: '공공데이터포털',
    detail: '운영기관 사정에 따라 요금·운영시간이 변경될 수 있습니다.',
  }
}

export function LotFacilitySummarySection({
  lot,
  verifiedGuide,
  fieldSources,
}: {
  lot: ParkingLot
  verifiedGuide?: VerifiedParkingGuide
  fieldSources?: FieldSources
}) {
  const rows: FacilityRow[] = []

  const structure = structureSummary(lot)
  if (structure) {
    rows.push({ label: '주차 형태', value: structure.value, detail: structure.detail })
  }

  const hours = hoursDetail(lot.operatingHours)
  if (hours) {
    rows.push({ label: '운영 시간', value: hours })
  }

  const pricing = formatLotPricing(lot)
  if (!pricing.isUnknown) {
    rows.push({
      label: '요금 체계',
      value: pricing.primary,
      detail: pricing.secondary,
    })
  }

  const payment = cleanText(lot.paymentMethods)
  if (payment) {
    rows.push({ label: '결제 수단', value: payment })
  }

  const notes = verifiedGuide ? null : cleanText(lot.notes)
  if (notes) {
    rows.push({ label: '이용 참고', value: notes })
  }

  const source = sourceSummary(verifiedGuide, fieldSources)
  rows.push({ label: '정보 출처', value: source.value, detail: source.detail })

  if (rows.length < 2) return null

  return (
    <SectionShell title="방문 전 기본 정보">
      <dl className="m-0 flex flex-col divide-y divide-zinc-100">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex flex-col gap-0.5 py-3 first:pt-0 last:pb-0 sm:flex-row sm:gap-4"
          >
            <dt className="w-24 shrink-0 text-[12.5px] font-semibold text-muted-foreground">
              {row.label}
            </dt>
            <dd className="m-0 flex flex-1 flex-col gap-0.5 text-[14.5px] leading-[1.6] text-ink">
              <span className="font-medium">{row.value}</span>
              {row.detail && <span className="text-[12.5px] text-ink-2">{row.detail}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </SectionShell>
  )
}
