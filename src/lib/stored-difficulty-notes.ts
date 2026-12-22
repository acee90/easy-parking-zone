import type { ParkingLot } from '@/types/parking'

/**
 * 공식 안내 페이지에 함께 보여 줄, 저장된 AI 요약의 난이도 문장.
 *
 * `aiSummary`·`aiTipVisit`은 외부 후기 수집을 종료하기 전에 블로그 글과 후기를 요약해 저장한 글이다.
 * 요금·운영시간·높이 제한은 공식 안내와 어긋날 수 있어, 그런 내용이 든 문장은 통째로 뺀다.
 */
const OFFICIAL_FACT =
  /\d\s*원|[만천]\s*원|요금|주차비|무료|유료|할인|정산|회차|영수증|구매|\d+\s*시간|\d{1,2}\s*시(?!간)|\d{1,2}:\d{2}|운영|영업|높이/
const DIFFICULTY =
  /진입|입구|출구|입차|출차|램프|경사|나선|회전|커브|통로|주차면|주차\s*칸|주차\s*공간|폭|좁|넓|기둥|혼잡|붐비|만차|대기|초보|난이도|평행\s*주차|기계식/

function sentences(text: string | undefined): string[] {
  return (text ?? '')
    .split(/(?<=[.!?])\s+|\n+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence !== '' && sentence !== 'null')
}

export interface StoredDifficultyNotes {
  text: string
  /** 요약을 저장한 날(YYYY-MM-DD). 모르면 null */
  savedOn: string | null
}

export function getStoredDifficultyNotes(
  lot: Pick<ParkingLot, 'aiSummary' | 'aiTipVisit' | 'aiSummaryUpdatedAt'>,
): StoredDifficultyNotes | null {
  const picked = [...sentences(lot.aiSummary), ...sentences(lot.aiTipVisit)].filter(
    (sentence) => DIFFICULTY.test(sentence) && !OFFICIAL_FACT.test(sentence),
  )
  if (picked.length === 0) return null
  return {
    text: [...new Set(picked)].join(' '),
    savedOn: lot.aiSummaryUpdatedAt?.match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? null,
  }
}
