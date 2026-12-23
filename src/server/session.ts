import { createAuth } from '@/lib/auth'

/**
 * 로그인한 이용자 id. 세션 쿠키가 없으면 인증 객체를 만들지 않고 바로 null 을 돌려준다.
 * 상세페이지 요청 대부분(크롤러·비로그인)이 여기에 해당한다.
 */
export async function getSessionUserId(request: Request): Promise<string | null> {
  if (!request.headers.get('cookie')?.includes('better-auth.session_token')) return null
  try {
    const session = await createAuth().api.getSession({ headers: request.headers })
    return session?.user?.id ?? null
  } catch {
    return null
  }
}
