import { ChevronDown } from 'lucide-react'
import { WikiMiniMap } from '@/components/WikiMiniMap'
import { ApproachPoints } from '@/components/wiki/ApproachPoints'
import { SectionShell } from '@/components/wiki/SectionShell'
import { getApproachPoints, splitSentences } from '@/lib/approach-points'
import { parkingOgImagePath } from '@/lib/og-image'
import type { ParkingVisitCheck } from '@/lib/parking-visit-checks'
import type { StoredDifficultyNotes } from '@/lib/stored-difficulty-notes'
import type { ParkingLot } from '@/types/parking'

export interface SavedNote {
  title: string
  text: string
}

/**
 * 들어가는 길. 화면 폭을 꽉 채운 지도로 시작해 조심할 점을 아이콘으로 보이고,
 * 글은 한 문장만 남긴 뒤 나머지를 접는다.
 */
export function LotLocationSection({
  lot,
  visitCheck,
  notes,
  difficultyNotes,
}: {
  lot: ParkingLot
  visitCheck?: ParkingVisitCheck
  /** 저장된 안내 요약. 앞의 것부터 대표 문장으로 쓴다 */
  notes: SavedNote[]
  /** 공식 안내가 있는 곳에서 저장된 요약 대신 보여 주는 난이도 문장 */
  difficultyNotes?: StoredDifficultyNotes | null
}) {
  const points = getApproachPoints(lot, visitCheck)
  const saved = difficultyNotes ? [{ title: '진입할 때', text: difficultyNotes.text }] : notes
  const folded = [
    ...(visitCheck ? [{ title: visitCheck.topic, text: visitCheck.advice }] : []),
    ...saved,
  ]
  // 그림으로 이미 말한 곳에서는 같은 문장을 되풀이하지 않는다
  const lead = points.length === 0 ? splitSentences(saved[0]?.text)[0] : undefined
  const hasMore = folded.length > 1 || (folded[0]?.text ?? '') !== (lead ?? '')
  const savedOn = difficultyNotes?.savedOn ? ` (${difficultyNotes.savedOn} 저장)` : ''
  const basis = [
    visitCheck ? '운전자 후기' : null,
    saved.length > 0 ? `예전 글과 후기를 AI가 요약해 저장한 안내${savedOn}` : null,
  ].filter(Boolean)

  return (
    <SectionShell title="들어가는 길">
      <div className="flex flex-col gap-5">
        <div className="-mx-4 sm:-mx-6">
          <WikiMiniMap
            lat={lot.lat}
            lng={lot.lng}
            name={lot.name}
            previewImageUrl={parkingOgImagePath(lot.id)}
            fullBleed
          />
        </div>

        <ApproachPoints points={points} />

        {basis.length > 0 && (
          <div className="flex flex-col gap-1">
            {lead && <p className="m-0 text-ink">{lead}</p>}
            <p className="m-0 text-[14px] leading-[1.55] text-muted-foreground">
              {basis.join('와 ')}를 참고했습니다. 지금 현장과 다를 수 있습니다.
            </p>
            {hasMore && (
              <details className="group">
                <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 text-[14px] font-semibold text-primary [&::-webkit-details-marker]:hidden">
                  안내 글 전체 보기
                  <ChevronDown
                    aria-hidden="true"
                    className="size-4 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
                  />
                </summary>
                <div className="flex flex-col gap-4 pt-1">
                  {folded.map((note) => (
                    <div key={note.title}>
                      <h3 className="m-0 mb-1 text-[18px] font-bold text-ink">{note.title}</h3>
                      <p className="m-0 whitespace-pre-line text-ink-2">{note.text}</p>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        )}
      </div>
    </SectionShell>
  )
}
