import type { ApproachPointKind } from '@/lib/approach-points'

export interface ParkingVisitCheck {
  id: string
  /** 상세페이지 그림 표지의 종류 */
  kind: ApproachPointKind
  name: string
  contentUpdatedAt: string
  topic: string
  advice: string
}

// 2026-12-13에 요금·평일 운영시간·면수와 직접 작성한 후기를 함께 확인한 곳.
// 현장 상황은 바뀔 수 있어, 개인의 경험을 확정된 운영 정책으로 안내하지 않는다.
export const PARKING_VISIT_CHECKS: ParkingVisitCheck[] = [
  {
    id: 'KA-25766279',
    kind: 'spiral',
    name: '현대백화점 압구정본점 주차장',
    contentUpdatedAt: '2026-12-23',
    topic: '나선형 진입로',
    advice:
      '나선형 진입로에서는 뒷바퀴가 앞바퀴보다 안쪽으로 회전합니다. 회전할 때 안쪽 연석과 차체 사이의 간격을 확인하세요.',
  },
  {
    id: '104-2-000008',
    kind: 'crowded',
    name: '능동 공영주차장',
    contentUpdatedAt: '2026-12-23',
    topic: '주말 오후 입차 대기',
    advice:
      '주말 오후에 입차를 기다렸다는 후기가 있습니다. 약속 시간이 정해져 있다면 주변 주차장과의 거리도 미리 비교해 두세요.',
  },
  {
    id: '104-2-000007',
    kind: 'narrowBay',
    name: '자양4동 공영',
    contentUpdatedAt: '2026-12-23',
    topic: '양꼬치거리 주차 공간',
    advice:
      '양꼬치거리 방문 시 진입로 폭과 실제 주차 칸의 폭을 따로 살펴보세요. 큰 차라면 주차 후 양쪽 문을 열 공간까지 확인하는 게 좋습니다.',
  },
  {
    id: 'KA-20590323',
    kind: 'narrowEntry',
    name: '망우본동공영주차장',
    contentUpdatedAt: '2026-12-23',
    topic: '주택가 골목 진입',
    advice:
      '주차장 안보다 입구까지 이어지는 주택가 골목이 좁게 느껴질 수 있습니다. 들어가기 전에 맞은편 차량과 교행할 공간을 살펴보세요.',
  },
  {
    id: '118-2-000026',
    kind: 'narrowBay',
    name: '문래근린공원공영주차장',
    contentUpdatedAt: '2026-12-23',
    topic: '경차 구역과 출차 공간',
    advice:
      '경차 구역 옆에 주차할 때는 옆 차량이 주차선을 넘어와 있는지 살펴보세요. 들어갈 수 있는 자리여도 나올 때 회전 공간이 부족할 수 있습니다.',
  },
  {
    id: 'KA-743539329',
    kind: 'oneWay',
    name: '흑석빗물펌프장 공영노외주차장',
    contentUpdatedAt: '2026-12-23',
    topic: '일방통행 진입 방향',
    advice:
      '입구에 접근할 때 일방통행 표지를 확인하세요. 출발 전에 내비게이션의 마지막 회전 지점과 실제 출입구 방향을 대조해 두세요.',
  },
  {
    id: '124-2-000004',
    kind: 'wideEntry',
    name: '안말 공영주차장',
    contentUpdatedAt: '2026-12-23',
    topic: '출입구 폭',
    advice:
      '출입구가 넓어 편했다는 후기가 있습니다. 출입구 폭과 개별 주차 칸의 폭은 다르니 큰 차라면 빈자리 옆 기둥 위치도 확인하세요.',
  },
  {
    id: '233-2-000090',
    kind: 'slope',
    name: '노작마을',
    contentUpdatedAt: '2026-12-23',
    topic: '경사로와 출구 차단기',
    advice:
      '출차할 때 경사와 차단기 위치를 함께 살펴보세요. 정산을 위해 멈추기 전에 차량 앞부분과 차단기 사이에 여유를 두세요.',
  },
  {
    id: 'KA-192783506',
    kind: 'narrowEntry',
    name: '동탄호수공원지하 공영주차장',
    contentUpdatedAt: '2026-12-23',
    topic: '지하 진입로와 주차 공간',
    advice:
      '입구가 좁아 보였지만 진입 후에는 자리에 여유가 있었다는 후기입니다. 공원 방문 후 돌아올 때를 대비해 지상으로 나가는 출입구 위치를 기록해 두세요.',
  },
  {
    id: 'KA-20590280',
    kind: 'crowded',
    name: '대인시장 공영주차장',
    contentUpdatedAt: '2026-12-23',
    topic: '시장 진입로 혼잡',
    advice:
      '시장으로 들어가는 길에 정차한 차량이 많았다는 후기가 있습니다. 주차장 안의 여유 공간과 별개로 입구까지 이동할 시간을 넉넉히 잡으세요.',
  },
  {
    id: '396-2-000025',
    kind: 'dark',
    name: '도마마을 다랭이논 주차장',
    contentUpdatedAt: '2026-12-23',
    topic: '야간 조명과 보행 동선',
    advice:
      '해가 진 뒤 조명이 부족했다는 후기가 있습니다. 낮에 도착해 저녁에 돌아온다면 주차 위치와 마을에서 주차장으로 이어지는 길을 미리 확인하세요.',
  },
]

export function getParkingVisitCheck(id: string) {
  return PARKING_VISIT_CHECKS.find((item) => item.id === id)
}
