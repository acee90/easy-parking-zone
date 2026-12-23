import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getSessionUserId } from './session'

const getSession = vi.hoisted(() => vi.fn())
const createAuth = vi.hoisted(() => vi.fn(() => ({ api: { getSession } })))
vi.mock('@/lib/auth', () => ({ createAuth }))

const request = (cookie?: string) => ({ headers: new Headers(cookie ? { cookie } : {}) }) as Request

describe('getSessionUserId', () => {
  beforeEach(() => vi.clearAllMocks())

  it('세션 쿠키가 없으면 인증 객체를 만들지 않는다', async () => {
    expect(await getSessionUserId(request())).toBeNull()
    expect(await getSessionUserId(request('parking_anon_id=anon_1'))).toBeNull()
    expect(createAuth).not.toHaveBeenCalled()
  })

  it.each([
    'better-auth.session_token=x',
    '__Secure-better-auth.session_token=x',
  ])('세션 쿠키가 있으면 이용자를 조회한다: %s', async (cookie) => {
    getSession.mockResolvedValue({ user: { id: 'u1' } })
    expect(await getSessionUserId(request(cookie))).toBe('u1')
  })

  it('조회가 실패하면 null', async () => {
    getSession.mockRejectedValue(new Error('down'))
    expect(await getSessionUserId(request('better-auth.session_token=x'))).toBeNull()
  })
})
