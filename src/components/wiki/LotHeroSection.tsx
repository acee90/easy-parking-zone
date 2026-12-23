import { Flame, MapPin, Pencil, Phone, ThumbsUp } from 'lucide-react'
import { useRef, useState } from 'react'
import { NavigationButton } from '@/components/NavigationButton'
import { FieldEditSheet } from '@/components/wiki/FieldEditSheet'
import { isUnconfirmedFree, lotFeeLabel, usageRestriction } from '@/lib/free-parking'
import { getBeginnerBadge } from '@/lib/geo-utils'
import { DEFAULT_FIELD_SOURCES, type FieldGroup, type FieldSources } from '@/lib/lot-field-groups'
import { hourlyFee } from '@/lib/near/hourly-fee'
import { formatPhone, formatTimeRange } from '@/lib/parking-display'
import { isAllDayFree, validDailyMax } from '@/lib/parking-fee'
import { getVerifiedParkingGuide } from '@/lib/verified-parking-guides'
import type { ParkingLot } from '@/types/parking'

interface Fact {
  group: FieldGroup
  label: string
  value: string
  caption?: string
  /** 값이 없다는 뜻. 숫자와 같은 무게로 그리지 않는다 */
  muted?: boolean
  /** 공식 안내로 확인한 값이라 제보를 받지 않는다 */
  locked?: boolean
}

/** 하루 = 1,440분. 이 이상을 기본시간으로 잡은 곳은 시간제가 아니라 정액제다 */
const MINUTES_PER_DAY = 1440

const won = (n: number) => `${n.toLocaleString('ko-KR')}원`

/** 1440분 → "24시간", 90분 → "1시간 30분", 30분 → "30분" */
function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes}분`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest === 0 ? `${hours}시간` : `${hours}시간 ${rest}분`
}

/**
 * 요금 칸. 1시간 요금은 역 페이지와 같은 `hourlyFee` 로 정해 두 화면이 어긋나지 않는다.
 * 계산할 수 없으면 아는 값만 적고 지어내지 않는다.
 */
function feeFact(lot: ParkingLot): Fact {
  const fact = (label: string, value: string, caption?: string): Fact => ({
    group: 'fee',
    label,
    value,
    caption,
  })
  const guide = getVerifiedParkingGuide(lot.id)
  const { fee, text, detail } = hourlyFee(lot)
  if (guide) {
    const caption = [detail, `공식 안내 ${guide.checkedAt} 확인`].filter(Boolean).join(' · ')
    const label = fee !== null && !guide.pricing.isFree ? '1시간 요금' : '주차 요금'
    return { ...fact(label, text, caption), locked: true }
  }
  if (usageRestriction(lot)) return fact('주차 요금', text)
  const { pricing } = lot
  if (isAllDayFree(pricing)) {
    return fact('주차 요금', text, isUnconfirmedFree(lot) ? '이용 조건 확인' : '종일 무료')
  }

  const { baseTime, baseFee, extraTime, extraFee } = pricing
  const dailyMax = validDailyMax(pricing)
  if (fee !== null) {
    const isFlatRate = baseTime >= MINUTES_PER_DAY
    const base =
      baseFee > 0
        ? `${formatMinutes(baseTime)} ${won(baseFee)}`
        : `최초 ${formatMinutes(baseTime)} 무료`
    const table =
      extraTime > 0 && extraFee > 0
        ? `${base}, 이후 ${formatMinutes(extraTime)}마다 ${won(extraFee)}`
        : base
    // 정액제이거나 1시간 요금과 같으면 하루 최대를 되풀이하지 않는다
    const daily =
      dailyMax !== null && !isFlatRate && dailyMax !== fee ? `하루 최대 ${won(dailyMax)}` : null
    return fact(
      isFlatRate ? '종일 정액' : '1시간 요금',
      text,
      [table, daily].filter(Boolean).join(' · '),
    )
  }
  if (detail) {
    const daily = dailyMax !== null ? `하루 최대 ${won(dailyMax)}` : null
    return fact('주차 요금', text, [detail, daily].filter(Boolean).join(' · '))
  }
  if (!pricing.isFree && dailyMax !== null) {
    return fact('하루 최대', won(dailyMax), '시간당 요금 정보 없음')
  }
  return { ...fact('주차 요금', '정보 없음'), muted: true }
}

/** 운영시간 칸. 캡션에는 평일과 다른 요일만 적는다. 구조화 데이터의 openingHours 가 화면에 보이는 자리다 */
function hoursFact(hours: ParkingLot['operatingHours']): Fact {
  const weekday = formatTimeRange(hours.weekday)
  const saturday = formatTimeRange(hours.saturday)
  const holiday = formatTimeRange(hours.holiday)
  const fact = (label: string, value: string, caption?: string): Fact => ({
    group: 'hours',
    label,
    value,
    caption,
  })

  // 평일을 모르면 아는 요일을 대신 세운다
  if (!weekday) {
    if (saturday && holiday) {
      return saturday === holiday
        ? fact('토·공휴일 운영', saturday, '평일 정보 없음')
        : fact('토요일 운영', saturday, `공휴일 ${holiday} · 평일 정보 없음`)
    }
    if (saturday) return fact('토요일 운영', saturday, '평일 정보 없음')
    if (holiday) return fact('공휴일 운영', holiday, '평일 정보 없음')
    return { ...fact('운영 시간', '정보 없음'), muted: true }
  }

  const sat = saturday && saturday !== weekday ? saturday : null
  const hol = holiday && holiday !== weekday ? holiday : null
  if (sat && sat === hol) return fact('평일 운영', weekday, `토·공휴일 ${sat}`)
  if (sat || hol) {
    const caption = [sat && `토 ${sat}`, hol && `공휴일 ${hol}`].filter(Boolean).join(' · ')
    return fact('평일 운영', weekday, caption)
  }
  const same = saturday === weekday && holiday === weekday
  return fact('평일 운영', weekday, same ? '토·공휴일 동일' : undefined)
}

/** 세 칸은 값이 없어도 항상 그린다. 빼면 모르는 것인지 그런 항목이 없는 것인지 구분되지 않는다 */
function buildFacts(lot: ParkingLot): Fact[] {
  return [
    feeFact(lot),
    hoursFact(lot.operatingHours),
    lot.totalSpaces > 0
      ? { group: 'spaces', label: '주차면', value: `${lot.totalSpaces.toLocaleString('ko-KR')}면` }
      : { group: 'spaces', label: '주차면', value: '정보 없음', muted: true },
  ]
}

export function LotHeroSection({
  lot,
  fieldSources = DEFAULT_FIELD_SOURCES,
  onEdited,
}: {
  lot: ParkingLot
  /** 각 칸의 값이 어디서 왔나. 「유저제보」 배지를 붙일지 가른다 */
  fieldSources?: FieldSources
  /** 제보가 즉시 반영됐을 때. 라우터를 다시 읽어 새 값을 세운다 */
  onEdited?: () => void
}) {
  const facts = buildFacts(lot)
  const guide = getVerifiedParkingGuide(lot.id)
  const restriction = guide ? null : usageRestriction(lot)
  const feeLabel = restriction ? null : lotFeeLabel(lot)
  // 「CGV 이용 시 최대 5시간 무료」처럼 요금 결정에 바로 쓰이는 짧은 조건만 올린다. 비고 전체는 「이용 정보」에 있다
  const notes = lot.notes?.trim() ?? ''
  const perk = !guide && !restriction && notes.length <= 60 && notes.includes('무료') ? notes : null
  const beginnerBadge = getBeginnerBadge(lot.difficulty)
  const phone = formatPhone(lot.phone)
  const [editing, setEditing] = useState<FieldGroup | null>(null)
  const openedBy = useRef<HTMLButtonElement | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  return (
    <div className="flex flex-col gap-4 break-keep [overflow-wrap:anywhere]">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {restriction && <Pill tone="risk">{restriction}</Pill>}
          {feeLabel && <Pill tone={feeLabel === '무료' ? 'good' : 'accent'}>{feeLabel}</Pill>}
          <Pill>{lot.type}</Pill>
          {beginnerBadge === 'easy' && (
            <Pill tone="good">
              <ThumbsUp className="size-3.5" />
              초보 추천
            </Pill>
          )}
          {beginnerBadge === 'hard' && (
            <Pill tone="risk">
              <Flame className="size-3.5" />
              초보 주의
            </Pill>
          )}
        </div>
        <h1 className="m-0 text-[26px] font-extrabold leading-[1.3] tracking-[-0.02em] text-ink">
          {lot.name}
        </h1>
        <p className="m-0 flex items-start gap-1.5 text-[14px] leading-[1.5] text-ink-2">
          <MapPin aria-hidden="true" className="mt-[3px] size-4 shrink-0" />
          <span>{lot.address}</span>
        </p>
      </div>

      {/* 요금이 먼저 읽히고, 운영시간과 주차면은 그 아래 나란히 받친다 */}
      <dl
        data-testid="lot-facts"
        className="m-0 grid grid-cols-2 gap-x-4 gap-y-3 border-y border-zinc-100 py-3"
      >
        {facts.map((fact) => {
          const lead = fact.group === 'fee'
          return (
            <div key={fact.group} className={`flex items-start gap-1 ${lead ? 'col-span-2' : ''}`}>
              <div className="flex min-w-0 flex-1 flex-col">
                <dt className="flex flex-wrap items-center gap-1.5 text-[14px] text-ink-2">
                  {fact.label}
                  {fieldSources[fact.group] === 'user' && <Pill tone="accent">유저제보</Pill>}
                </dt>
                <dd className="m-0 flex flex-col gap-0.5">
                  <span
                    className={
                      fact.muted
                        ? 'text-[18px] font-semibold text-muted-foreground'
                        : `font-extrabold tabular-nums text-ink ${lead ? 'text-[32px] leading-[1.25] tracking-[-0.03em]' : 'text-[18px] tracking-[-0.01em]'}`
                    }
                  >
                    {fact.value}
                  </span>
                  {fact.caption && (
                    <span className="text-[14px] leading-[1.45] tabular-nums text-muted-foreground">
                      {fact.caption}
                    </span>
                  )}
                </dd>
              </div>
              {/* 칸 전체를 누르게 두면 읽으려고 짚은 손가락에 폼이 열린다. 연필로만 연다 */}
              {!fact.locked && (
                <button
                  type="button"
                  onClick={(event) => {
                    openedBy.current = event.currentTarget
                    setEditing(fact.group)
                  }}
                  aria-label={`${fact.label} 수정 제안`}
                  className="-mt-2.5 -mr-2 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Pencil aria-hidden="true" className="size-4" />
                </button>
              )}
            </div>
          )
        })}
      </dl>

      {perk && (
        <p className="m-0 text-[14px] leading-[1.5] text-ink-2">
          <span className="font-bold text-good">무료 조건</span> {perk}
        </p>
      )}

      <div className="flex gap-2">
        <NavigationButton
          lat={lot.lat}
          lng={lot.lng}
          name={lot.name}
          lotId={lot.id}
          wrapperClassName="min-w-0 flex-1"
          buttonClassName="h-12 w-full text-[17px] font-bold"
        />
        {phone && (
          <a
            href={`tel:${phone}`}
            aria-label={`전화 ${phone}`}
            className="inline-flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-full bg-hair-2 px-5 text-[17px] font-bold text-ink hover:text-primary"
          >
            <Phone aria-hidden="true" className="size-4" />
            전화
          </a>
        )}
      </div>

      <p className="m-0 text-[14px] leading-[1.5] text-muted-foreground">
        {!guide && lot.infoUpdatedAt && (
          <>
            <time dateTime={lot.infoUpdatedAt}>{lot.infoUpdatedAt}</time>에 갱신한 자료입니다.{' '}
          </>
        )}
        비었거나 틀린 정보는 연필을 눌러 알려 주세요.
      </p>
      <p role="status" className="m-0 text-[14px] font-semibold text-good empty:hidden">
        {toast}
      </p>

      <FieldEditSheet
        lot={lot}
        group={editing}
        fieldSources={fieldSources}
        returnFocus={() => openedBy.current?.focus()}
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        onSubmitted={(status) => {
          setToast(status === 'applied' ? '반영됐어요' : '접수됐어요 · 확인 후 반영돼요')
          setTimeout(() => setToast(null), 4000)
          if (status === 'applied') onEdited?.()
        }}
      />
    </div>
  )
}

function Pill({
  children,
  tone = 'neutral',
}: {
  children: React.ReactNode
  tone?: 'neutral' | 'accent' | 'good' | 'risk'
}) {
  const TONE = {
    neutral: 'bg-hair-2 text-ink-2',
    accent: 'bg-accent-tint text-accent-ink',
    good: 'bg-good-tint text-good',
    risk: 'bg-risk-tint text-risk',
  } as const
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-bold ${TONE[tone]}`}
    >
      {children}
    </span>
  )
}
