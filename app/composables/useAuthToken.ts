/**
 * The bearer token, kept in a cookie so the server render and the browser read the same value.
 *
 * Set it after a login (`useAuthToken().value = token`) and clear it with `null`. The API
 * plugin reads it fresh on every request, so a change takes effect immediately.
 *
 * If your API authenticates with an httpOnly session cookie instead, you can delete this file
 * and the `Authorization` header in `app/plugins/api.ts`; the plugin already forwards the
 * incoming cookies during SSR.
 */
export function useAuthToken() {
  return useCookie<string | null>('auth_token', {
    default: () => null,
    path: '/',
    sameSite: 'lax',
    secure: !import.meta.dev,
    maxAge: 60 * 60 * 24 * 7
  })
}
