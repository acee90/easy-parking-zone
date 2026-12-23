import { SectionShell } from '@/components/wiki/SectionShell'
import type { FieldSources } from '@/lib/lot-field-groups'
import { formatPhone } from '@/lib/parking-display'
import type { VerifiedParkingGuide } from '@/lib/verified-parking-guides'
import type { ParkingLot } from '@/types/parking'

interface FacilityRow {
  label: string
  value: string
  detail?: string
  /** 휴대폰에는 첫 화면에 전화 버튼이 있어 번호를 넓은 화면에서만 적는다 */
  wideOnly?: boolean
}

function cleanText(raw: string | undefined | null): string | null {
  const trimmed = raw?.trim()
  if (!trimmed || ['null', 'undefined', 'NULL', '-', '없음', '해당없음'].includes(trimmed))
    return null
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
  }

  return { value: `${typeLabel} 주차장`, detail }
}

function sourceSummary(
  lotId: string,
  verifiedGuide: VerifiedParkingGuide | undefined,
  fieldSources: FieldSources | undefined,
): { value: string; detail?: string } {
  if (verifiedGuide) {
    return {
      value: `운영기관 공식 안내 (${verifiedGuide.checkedAt} 확인)`,
      detail: verifiedGuide.source.label,
    }
  }
  // 숫자로 시작하는 id 만 공공데이터다. 나머지는 지도·주차 서비스에서 가져왔다
  const base = /^\d/.test(lotId) ? '공공데이터포털' : '지도·주차 서비스 등록 정보'
  const hasUserEdit = Boolean(fieldSources && Object.values(fieldSources).includes('user'))
  if (hasUserEdit) {
    return {
      value: `${base} · 이용자 제보 반영`,
      detail: '일부 항목은 이용자 제보로 보완되었으며 실제 현장 안내를 우선 확인하세요.',
    }
  }
  return { value: base }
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
  // 형태 이름만 있으면 첫 화면 배지와 같은 말이라 적지 않는다
  if (structure?.detail) {
    rows.push({ label: '주차 형태', value: structure.value, detail: structure.detail })
  }

  const payment = cleanText(lot.paymentMethods)
  if (payment) {
    rows.push({ label: '결제 수단', value: payment })
  }

  const notes = verifiedGuide ? null : cleanText(lot.notes)
  if (notes) {
    rows.push({ label: '이용 참고', value: notes })
  }

  const phone = formatPhone(lot.phone)
  if (phone) rows.push({ label: '전화', value: phone, wideOnly: true })

  if (lot.poiTags && lot.poiTags.length > 0) {
    rows.push({ label: '가까운 곳', value: lot.poiTags.join(' · ') })
  }

  const source = sourceSummary(lot.id, verifiedGuide, fieldSources)
  rows.push({ label: '정보 출처', value: source.value, detail: source.detail })

  return (
    <SectionShell title="이용 정보">
      <dl className="m-0 flex flex-col divide-y divide-zinc-100">
        {rows.map((row) => (
          <div
            key={row.label}
            className={`${row.wideOnly ? 'hidden sm:flex' : 'flex'} gap-3 py-2.5 break-keep first:pt-0 last:pb-0 [overflow-wrap:anywhere]`}
          >
            <dt className="w-[72px] shrink-0 text-[14px] leading-[1.9] text-muted-foreground">
              {row.label}
            </dt>
            <dd className="m-0 flex min-w-0 flex-1 flex-col gap-0.5 text-[17px] leading-[1.55] text-ink">
              <span className="font-medium">{row.value}</span>
              {row.detail && <span className="text-[14px] text-ink-2">{row.detail}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </SectionShell>
  )
}
