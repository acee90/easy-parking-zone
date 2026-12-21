import { describe, expect, it } from 'vitest'
import { handleOgImage, parseOgPath } from './og-handler'

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

function fakeDb(data: {
  destination?: Record<string, unknown> | null
  destinationLots?: Record<string, unknown>[]
  parkingLot?: Record<string, unknown> | null
  nearbyLots?: Record<string, unknown>[]
}) {
  return {
    prepare(sql: string) {
      return {
        bind() {
          return this
        },
        async first() {
          if (sql.includes('FROM destinations')) return data.destination ?? null
          if (sql.includes('FROM parking_lots p')) return data.parkingLot ?? null
          return null
        },
        async all() {
          if (sql.includes('FROM destination_lots')) return { results: data.destinationLots ?? [] }
          if (sql.includes('FROM parking_lots')) return { results: data.nearbyLots ?? [] }
          return { results: [] }
        },
      }
    },
  } as unknown as D1Database
}

describe('handleOgImage', () => {
  it('허용된 경로만 파싱하고 나머지는 404/405를 반환한다', async () => {
    expect(parseOgPath('/api/og/guide/seongsu-station.png')).toEqual({
      kind: 'guide',
      slug: 'seongsu-station',
    })
    expect(parseOgPath('/api/og/near/D-0152.png')).toEqual({ kind: 'near', destId: 'D-0152' })
    expect(parseOgPath('/api/og/wiki/KA-1869470080.png')).toEqual({
      kind: 'wiki',
      lotId: 'KA-1869470080',
    })
    expect(parseOgPath('/api/og/wiki/../secret.png')).toBeNull()

    expect((await handleOgImage('/api/og/unknown.png', 'GET', fakeDb({}))).status).toBe(404)
    expect((await handleOgImage('/api/og/near/D-9999.png', 'GET', fakeDb({}))).status).toBe(404)
    expect((await handleOgImage('/api/og/near/D-0152.png', 'POST', fakeDb({}))).status).toBe(405)
  })

  it('HEAD는 image/png 헤더와 빈 본문을 돌려주고 GET은 PNG 바이트를 생성한다', async () => {
    const db = fakeDb({
      destination: {
        id: 'D-0152',
        name: '성수역',
        address: '서울 성동구 성수동2가',
        lat: 37.544569,
        lng: 127.055982,
        lot_count: 16,
      },
      destinationLots: [
        {
          parking_lot_id: 'KA-1869470080',
          distance_m: 104,
          lat: 37.544,
          lng: 127.056,
          is_free: 0,
          base_time: 5,
          base_fee: 250,
          extra_time: 5,
          extra_fee: 250,
          daily_max: null,
          monthly_pass: null,
        },
      ],
    })

    const head = await handleOgImage('/api/og/near/D-0152.png', 'HEAD', db, undefined, {
      cache: null,
    })
    expect(head.status).toBe(200)
    expect(head.headers.get('Content-Type')).toBe('image/png')
    expect(await head.text()).toBe('')

    // 폰트 네트워크 호출 없이도 기본 폰트 폴백으로 PNG 시그니처를 확인한다.
    const get = await handleOgImage('/api/og/near/D-0152.png', 'GET', db, undefined, {
      cache: null,
      loadFonts: async () => [],
    })
    expect(get.status).toBe(200)
    expect(get.headers.get('Content-Type')).toBe('image/png')
    const bytes = new Uint8Array(await get.arrayBuffer())
    expect([...bytes.slice(0, 8)]).toEqual(PNG_MAGIC)
    expect(bytes.byteLength).toBeGreaterThan(1000)
  })
})
