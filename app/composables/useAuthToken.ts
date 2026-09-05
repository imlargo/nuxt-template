/**
 * El token de sesión, guardado en cookie para que el render del servidor y el
 * navegador lean el mismo valor.
 *
 * Asignar tras el login (`useAuthToken().value = token`) y limpiar con `null`.
 * `ApiClient` lo relee en cada request, así que el cambio aplica de inmediato.
 *
 * Ojo con la semántica de `useCookie`: cada llamada devuelve un `ref` propio, no
 * uno compartido. En el navegador eso da igual — escribir uno actualiza
 * `document.cookie` y la siguiente llamada lo vuelve a leer — pero en SSR el
 * valor sale siempre de la cookie de la petición entrante, no de una asignación
 * hecha antes en el mismo render.
 *
 * Si tu backend autentica con una cookie de sesión httpOnly, puedes borrar este
 * archivo y quitar `getToken` de `nuxtDefaults()` en `app/lib/core/api/index.ts`:
 * las factories ya reenvían las cookies entrantes durante el SSR.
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
