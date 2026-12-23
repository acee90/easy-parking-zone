import type { ParkingLot } from '@/types/parking'

/** 들어가고 댈 때 달라지는 점. 아이콘 하나와 짧은 말로 보여 준다 */
export type ApproachPointKind =
  | 'spiral'
  | 'narrowEntry'
  | 'narrowAisle'
  | 'narrowBay'
  | 'slope'
  | 'mechanical'
  | 'crowded'
  | 'wideEntry'
  | 'wideBay'
  | 'oneWay'
  | 'dark'

export interface ApproachPoint {
  kind: ApproachPointKind
  label: string
  /** 편한 점이면 true, 조심할 점이면 false */
  good: boolean
}

/** 부정문, 모른다는 문장, 다른 곳 이야기는 뜻을 거꾸로 읽을 수 있어 문장째 버린다 */
const SKIP =
  /않|아니|아닌|없|못하|일부|대부분|다양한|처럼|민영|시장 내부|계단|도보|보행|등산|오르막|혼잡도가 낮|덜 (혼잡|붐)|비기계|확인|정보|자료|파악|문의|인근|주변|일대|지역|골목|대안|다른 주차장|따라 다|수도 있|피하|제외/

const RULES: (ApproachPoint & { pattern: RegExp })[] = [
  {
    kind: 'spiral',
    label: '급하게 도는 진입로',
    good: false,
    pattern: /나선|골뱅이|급커브|90도\s*(커브|회전)|급격한\s*(커브|회전)/,
  },
  {
    kind: 'narrowEntry',
    label: '좁은 진입로',
    good: false,
    pattern:
      /(진입로|진입\s*통로|출입구|입구|입출차\s*너비)(가|는|도|이|의)?\s*(폭이|매우|다소|상당히|조금|너무|살짝|최악으로|\s)*(좁|협소)|(좁은|협소한)\s*(진입로|출입구|입구)/,
  },
  {
    kind: 'narrowAisle',
    label: '좁은 통로',
    good: false,
    pattern: /통로(가|는|도|와)?\s*(폭이|매우|다소|상당히|조금|\s)*(좁|협소)|(좁은|협소한)\s*통로/,
  },
  {
    kind: 'narrowBay',
    label: '좁은 주차 칸',
    good: false,
    pattern:
      /(주차면|주차\s*칸|주차\s*폭)(이|은|도|의)?\s*(폭이|크기가|간격이|매우|다소|상당히|조금|너무|살짝|\s)*(좁|협소)|(좁은|협소한)\s*(주차면|주차\s*칸)/,
  },
  {
    kind: 'slope',
    label: '가파른 경사',
    good: false,
    pattern: /급경사|가파[르른]|경사가\s*(매우|다소|꽤|\s)*(급|심)/,
  },
  { kind: 'mechanical', label: '기계식 주차', good: false, pattern: /기계식/ },
  {
    kind: 'crowded',
    label: '붐비는 시간 있음',
    good: false,
    pattern: /(주말|평일|오전|오후|저녁|점심|시간대|행사)[^.]{0,30}(혼잡|만차|붐|대기|막히)/,
  },
  {
    kind: 'wideEntry',
    label: '넓은 진입로',
    good: true,
    pattern:
      /(진입로|출입구)(가|는|도|이)?\s*(폭이|매우|비교적|완전|아주|정말|\s)*넓(?!이)|넓은\s*(진입로|출입구)/,
  },
  {
    kind: 'wideBay',
    label: '넓은 주차 칸',
    good: true,
    pattern:
      /(주차면|주차\s*칸)(이|은|도)?\s*(폭이|크기가|간격이|매우|비교적|\s)*넓(?!이)|넓은\s*주차\s*칸/,
  },
]

/** 넓다와 좁다가 함께 나오면 어느 쪽도 믿을 수 없다 */
const CONFLICTS: [ApproachPointKind, ApproachPointKind][] = [
  ['narrowEntry', 'wideEntry'],
  ['narrowBay', 'wideBay'],
]

export function splitSentences(text: string | null | undefined): string[] {
  return (text ?? '')
    .replace(/([.!?])\s+/g, '$1\n')
    .split(/\n+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence !== '' && sentence !== 'null')
}

/** 저장된 안내 글에서 분명하게 말한 점만 뽑는다. 사람이 확인한 점이 있으면 앞에 세운다 */
export function getApproachPoints(
  lot: Pick<ParkingLot, 'aiSummary' | 'aiTipVisit'>,
  checked?: { kind: ApproachPointKind; topic: string },
): ApproachPoint[] {
  const sentences = [...splitSentences(lot.aiSummary), ...splitSentences(lot.aiTipVisit)].filter(
    (sentence) => !SKIP.test(sentence),
  )
  const found = RULES.filter((rule) => sentences.some((s) => rule.pattern.test(s)))
  const kinds = new Set(found.map((rule) => rule.kind))
  const conflicted = new Set(CONFLICTS.filter((pair) => pair.every((k) => kinds.has(k))).flat())
  const first: ApproachPoint[] = checked
    ? checked.kind === 'wideEntry'
      ? [{ kind: checked.kind, label: '넓은 출입구', good: true }]
      : [{ kind: checked.kind, label: checked.topic, good: false }]
    : []
  return [
    ...first,
    ...found
      .filter((rule) => !conflicted.has(rule.kind) && rule.kind !== checked?.kind)
      .map(({ kind, label, good }) => ({ kind, label, good })),
  ]
}
