// 후기·요약·안내는 없지만 검색 유입이 확인되어 색인을 유지하는 주차장.
// 2026-12-29 기준 네이버 서치어드바이저 웹문서 TOP 30(30일·90일)과 GA4 90일 조회 상위 30곳에서
// noindex로 응답하던 곳만 골랐다.
export const SEARCH_TRAFFIC_LOTS = [
  { id: 'KA-1942746365', name: 'GTX-A킨텍스역 임시공영주차장' },
  { id: 'KA-27273886', name: 'aT센터 주차장' },
  { id: 'KA-1567543670', name: '강매석교공원 주차장' },
  { id: 'KA-26539616', name: '공주역 주차장2' },
  { id: 'KA-1480439636', name: '광명새빛공원 주차장' },
  { id: 'KA-12160351', name: '남산공원 회현자락 공영주차장' },
  { id: 'KA-1471550377', name: '노비아갈라웨딩 주차장' },
  { id: 'KA-1155728213', name: '도곡초등학교 공영주차장' },
  { id: 'HP-844', name: '동덕여대' },
  { id: 'HP-71', name: '분당퍼스트타워점' },
  { id: 'KA-18071709', name: '서울특별시청 서소문청사 주차장' },
  { id: 'KA-8457455', name: '설악산소공원 주차장' },
  { id: 'KA-950102205', name: '옥수동성당 주차장' },
  { id: 'KA-1461681949', name: '용산전자랜드 본관 주차장' },
  { id: 'KA-20587392', name: '창경궁 주차장' },
  { id: 'MODU-95899', name: '케이엠파크 동대구역대영빌딩 주차장' },
  { id: 'MODU-266238', name: '케이엠파크 르웨스트시티타워 주차장' },
  { id: 'KA-26988660', name: '한국방송통신대학교 공공주차장' },
]

const SEARCH_TRAFFIC_LOT_IDS = new Set(SEARCH_TRAFFIC_LOTS.map(({ id }) => id))

export function hasConfirmedSearchTraffic(id: string) {
  return SEARCH_TRAFFIC_LOT_IDS.has(id)
}
