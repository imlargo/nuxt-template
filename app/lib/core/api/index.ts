import { ApiClient, type ApiClientOptions } from './client'

export { ApiClient, expectBody } from './client'
export type { ApiOptions, ApiClientOptions, AuthScheme } from './client'
export {
    AppError,
    ApiError,
    ValidationError,
    normalizeError,
    getErrorMessage,
    isApiErrorResponse,
    toApiError,
    toFieldErrors
} from './errors'
export type { ErrorCode } from './errors'

/**
 * Defaults que solo tienen sentido dentro de una petición de Nuxt.
 *
 * En SSR reenvía las cookies entrantes para que el backend vea la sesión del
 * usuario, y toma el token de `useAuthToken()` capturando el `ref` aquí — no
 * dentro de la closure, que se ejecuta por request y puede correr ya fuera del
 * contexto de Nuxt.
 */
/**
 * En SSR `fetch` exige una URL absoluta, así que una base vacía o relativa
 * (`''`, `'/api'`) se resuelve contra el origen de la petición en curso. En el
 * navegador se deja tal cual: la relativa ya cuelga del origen actual.
 */
function resolveBaseUrl(value: string): string {
    if (/^https?:\/\//i.test(value)) return value
    return import.meta.server ? new URL(value || '/', useRequestURL().origin).href.replace(/\/$/, '') : value
}

function nuxtDefaults(): Partial<ApiClientOptions> {
    const token = useAuthToken()
    const forwarded = import.meta.server ? useRequestHeaders(['cookie']) : {}

    return {
        headers: forwarded,
        getToken: () => token.value
    }
}

/**
 * Crea un `ApiClient` apuntando al backend principal (`runtimeConfig.public.apiURL`).
 *
 * Llamar dentro de constructores o funciones (p. ej. en `BaseService`), nunca a
 * nivel de módulo: `useRuntimeConfig()` requiere contexto de Nuxt activo, y en
 * SSR un cliente a nivel de módulo lo compartirían todos los usuarios a la vez.
 */
export function createApiClient(options: Partial<ApiClientOptions> = {}): ApiClient {
    const config = useRuntimeConfig()
    return new ApiClient({
        baseUrl: resolveBaseUrl(config.public.apiURL),
        ...nuxtDefaults(),
        ...options
    })
}

/**
 * Crea un `ApiClient` apuntando a las rutas Nitro internas de este mismo servidor
 * Nuxt (`server/api/*`).
 *
 * `baseUrl` vacío: son rutas relativas al propio origen, nunca a un backend
 * externo. En SSR `fetch` necesita una URL absoluta, así que se resuelve contra
 * el origen de la petición en curso.
 */
export function createInternalApiClient(options: Partial<ApiClientOptions> = {}): ApiClient {
    return new ApiClient({
        baseUrl: resolveBaseUrl(''),
        ...nuxtDefaults(),
        ...options
    })
}

/**
 * Plantilla para un backend adicional. Duplicar esta función por cada host
 * distinto — un `ApiClient` por backend, y los endpoints siempre rutas
 * relativas, nunca URLs completas coladas en un servicio.
 *
 * ```ts
 * export function createBillingApiClient(options: Partial<ApiClientOptions> = {}): ApiClient {
 *     const config = useRuntimeConfig()
 *     return new ApiClient({
 *         baseUrl: config.public.billingURL,
 *         ...nuxtDefaults(),
 *         ...options
 *     })
 * }
 * ```
 */
