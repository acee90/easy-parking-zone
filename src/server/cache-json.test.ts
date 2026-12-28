import { beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({ get: vi.fn(), run: vi.fn() }))
vi.mock('@/db', () => ({ getDb: () => db }))

import { sharedJson } from './cache-json'

describe('sharedJson', () => {
  beforeEach(() => {
    db.get.mockReset()
    db.run.mockReset().mockResolvedValue(undefined)
  })

  it('공용 캐시에 값이 있으면 다시 계산하지 않는다', async () => {
    db.get.mockResolvedValue({ version: 63, value: '{"n":1}' })
    const load = vi.fn()
    expect(await sharedJson('k', 86400, load)).toEqual({ n: 1 })
    expect(load).not.toHaveBeenCalled()
    expect(db.run).not.toHaveBeenCalled()
  })

  it('값이 없으면 계산해 저장한다', async () => {
    db.get.mockResolvedValue({ version: 63, value: null })
    expect(await sharedJson('k', 86400, async () => ({ n: 2 }))).toEqual({ n: 2 })
    expect(db.run).toHaveBeenCalledTimes(1)
  })

  it('표가 없으면 계산만 하고 저장하지 않는다', async () => {
    db.get.mockRejectedValue(new Error('no such table'))
    expect(await sharedJson('k', 86400, async () => 3)).toBe(3)
    expect(db.run).not.toHaveBeenCalled()
  })

  it('저장에 실패해도 결과는 돌려준다', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    db.get.mockResolvedValue({ version: 63, value: null })
    db.run.mockRejectedValue(new Error('write failed'))
    expect(await sharedJson('k', 86400, async () => 4)).toBe(4)
  })

  it('계산에 실패하면 저장하지 않고 오류를 넘긴다', async () => {
    db.get.mockResolvedValue({ version: 63, value: null })
    await expect(
      sharedJson('k', 86400, async () => {
        throw new Error('load failed')
      }),
    ).rejects.toThrow('load failed')
    expect(db.run).not.toHaveBeenCalled()
  })
})
