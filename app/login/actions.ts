'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { verifyPassword } from '@/lib/auth/password'
import { safeNext } from '@/lib/auth/next'
import { SESSION_COOKIE, SESSION_MAX_AGE_S, signSession } from '@/lib/auth/session'

export type LoginState = { error: string | null }

// 登入本身不需要 requireSession()，其他 Server Action 都要。
export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  const password = form.get('password')
  const hash = process.env.APP_PASSWORD_HASH
  const secret = process.env.SESSION_SECRET
  const ok =
    typeof password === 'string' && !!hash && !!secret && secret.length >= 32 && (await verifyPassword(password, hash))
  if (!ok) return { error: '密碼不對' }

  const token = await signSession(secret!, new Date())
  ;(await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_S,
  })
  redirect(safeNext(form.get('next')))
}
