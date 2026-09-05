/**
 * `ApiClient` — la superficie HTTP que usan los servicios.
 *
 * El transporte es [`air`](https://github.com/imlargo/air): de ahí salen el
 * `baseURL`, la serialización de query y body, el parseo de la respuesta, el
 * retry y el timeout. Lo que agrega esta clase es lo que `air` deliberadamente
 * no hace, porque depende de la app: resolver el token de auth en cada request
 * y normalizar cualquier fallo a `ApiError`.
 *
 * Un `ApiClient` por backend. Las factories están en `./index.ts`.
 */
import { create as createAirClient } from '@imlargo/air'
import { retry } from '@imlargo/air/retry'
import type { AirClient, AirOptions, AirResponse, Fetch } from '@imlargo/air'
import { toApiError } from './errors'

/**
 * Opciones de un request. Son las de `air` menos las que fija el cliente
 * (`baseURL`, `fetch`) o el verbo (`method`, `body`): `query`, `headers`,
 * `signal`, `parse`, `credentials`, `cache`, y cualquier campo de `RequestInit`.
 */
export type ApiOptions = Omit<AirOptions, 'baseURL' | 'fetch' | 'method' | 'body'>

export type AuthScheme = 'Bearer' | 'token'

export type ApiClientOptions = {
    /** Prefijo de toda ruta. Vacío para las rutas Nitro de este mismo servidor. */
    baseUrl: string
    defaultToken?: string
    /** Tiene precedencia sobre `defaultToken` — se invoca en cada request para leer el token vigente. */
    getToken?: () => string | null
    /**
     * Esquema del header `Authorization`. La mayoría de backends usan `Bearer`
     * (default); algunos firman con `Authorization: token <valor>`.
     */
    authScheme?: AuthScheme
    /** Headers fijos del cliente. `null` en un valor borra un header heredado. */
    headers?: Record<string, string | null>
    /** Milisegundos por request. `0` desactiva el timeout. */
    timeout?: number
    /** Intentos totales, el primero incluido. `1` desactiva el retry. */
    retries?: number
    /**
     * El `fetch` que envía cada request. En el servidor, el `fetch` por petición
     * del framework; en tests, un doble. Por defecto el `fetch` global.
     */
    fetch?: Fetch
}

const DEFAULT_TIMEOUT = 15_000
const DEFAULT_RETRIES = 3

/**
 * Estrecha el `T | null` que devuelve todo verbo a `T`, para endpoints que
 * siempre responden con body. Lanza si la respuesta vino vacía (un `204`).
 */
export function expectBody<T>(value: T | null, message = 'La respuesta no traía body.'): T {
    if (value === null) throw new Error(message)
    return value
}

export class ApiClient {
    private readonly config: ApiClientOptions
    /** El cliente `air` subyacente, ya configurado. Escotilla para lo que no cubren los verbos. */
    readonly http: AirClient

    constructor(options: ApiClientOptions) {
        this.config = { ...options }

        const timeout = options.timeout ?? DEFAULT_TIMEOUT
        const retries = options.retries ?? DEFAULT_RETRIES

        this.http = createAirClient({
            baseURL: options.baseUrl,
            credentials: 'include',
            fetch: retries > 1 ? retry({ attempts: retries, fetch: options.fetch }) : options.fetch,

            // Función, no objeto: se relee en cada request. Un `Authorization`
            // congelado al construir el cliente queda viejo tras el primer refresh.
            headers: () => ({
                Accept: 'application/json',
                ...options.headers,
                ...this.authHeader(this.resolveToken())
            }),

            // `air` no trae timeout por defecto. La forma de función le da a cada
            // request su propia señal: una instancia compartida solo sirve una vez.
            signal: timeout > 0 ? () => AbortSignal.timeout(timeout) : undefined
        })
    }

    private resolveToken(perRequestToken?: string): string {
        if (perRequestToken) return perRequestToken
        if (this.config.getToken) return this.config.getToken() ?? ''
        return this.config.defaultToken ?? ''
    }

    /** `null` borra el header heredado, que es lo que hace falta para un request anónimo. */
    private authHeader(token: string): Record<string, string | null> {
        const scheme = this.config.authScheme ?? 'Bearer'
        return { Authorization: token ? `${scheme} ${token}` : null }
    }

    /**
     * El cliente que envía este request: el propio, o uno derivado que sobreescribe
     * el `Authorization` cuando el caller pasó un token explícito.
     */
    private clientFor(token?: string): AirClient {
        if (token === undefined) return this.http
        return this.http.create({ headers: this.authHeader(this.resolveToken(token)) })
    }

    private async request<T>(
        method: string,
        endpoint: string,
        options: ApiOptions = {},
        body?: unknown,
        token?: string
    ): Promise<T | null> {
        try {
            return await this.clientFor(token)<T>(endpoint, { ...options, method, body })
        } catch (error) {
            throw toApiError(error)
        }
    }

    get<T>(endpoint: string, options?: ApiOptions, token?: string): Promise<T | null> {
        return this.request<T>('GET', endpoint, options, undefined, token)
    }

    head(endpoint: string, options?: ApiOptions, token?: string): Promise<null> {
        return this.request<never>('HEAD', endpoint, options, undefined, token)
    }

    options<T>(endpoint: string, options?: ApiOptions, token?: string): Promise<T | null> {
        return this.request<T>('OPTIONS', endpoint, options, undefined, token)
    }

    post<T, D = unknown>(
        endpoint: string,
        data?: D,
        options?: ApiOptions,
        token?: string
    ): Promise<T | null> {
        return this.request<T>('POST', endpoint, options, data, token)
    }

    put<T, D = unknown>(
        endpoint: string,
        data?: D,
        options?: ApiOptions,
        token?: string
    ): Promise<T | null> {
        return this.request<T>('PUT', endpoint, options, data, token)
    }

    patch<T, D = unknown>(
        endpoint: string,
        data?: D,
        options?: ApiOptions,
        token?: string
    ): Promise<T | null> {
        return this.request<T>('PATCH', endpoint, options, data, token)
    }

    delete<T, D = unknown>(
        endpoint: string,
        data?: D,
        options?: ApiOptions,
        token?: string
    ): Promise<T | null> {
        return this.request<T>('DELETE', endpoint, options, data, token)
    }

    /**
     * Request que además devuelve el `Response`, para leer headers, status o la
     * URL final. El body ya viene parseado en `data`.
     */
    async raw<T>(
        method: string,
        endpoint: string,
        options: ApiOptions = {},
        body?: unknown,
        token?: string
    ): Promise<AirResponse<T | null>> {
        try {
            return await this.clientFor(token).raw<T>(endpoint, { ...options, method, body })
        } catch (error) {
            throw toApiError(error)
        }
    }

    /**
     * El body sin leer, como stream. Para SSE, NDJSON o descargas grandes que se
     * consumen a medida que llegan.
     */
    async stream(
        endpoint: string,
        options: ApiOptions & { method?: string } = {},
        token?: string
    ): Promise<ReadableStream<Uint8Array> | null> {
        try {
            return await this.clientFor(token)(endpoint, {
                ...options,
                method: options.method ?? 'GET',
                parse: 'stream'
            })
        } catch (error) {
            throw toApiError(error)
        }
    }

    /**
     * Descarga un archivo: el `Blob` y el nombre que declara `Content-Disposition`
     * (`null` si el header no viene).
     */
    async download(
        endpoint: string,
        options: ApiOptions = {},
        token?: string
    ): Promise<{ blob: Blob; filename: string | null }> {
        const { data, response } = await this.raw<Blob>(
            'GET',
            endpoint,
            { ...options, parse: 'blob' },
            undefined,
            token
        )
        return {
            blob: data ?? new Blob(),
            filename: filenameFromDisposition(response.headers.get('content-disposition'))
        }
    }

    /** La URL absoluta de un endpoint, sin enviar nada. Para `<a href>` o `EventSource`. */
    createUrl(endpoint: string): string {
        return `${this.config.baseUrl}${endpoint}`
    }

    /** Deriva un cliente con las mismas opciones más las que se pasen. */
    create(overrides: Partial<ApiClientOptions> = {}): ApiClient {
        return new ApiClient({ ...this.config, ...overrides })
    }
}

/** Lee el nombre de archivo de un `Content-Disposition`, prefiriendo la forma `filename*`. */
function filenameFromDisposition(header: string | null): string | null {
    if (!header) return null
    const encoded = header.match(/filename\*=(?:UTF-8'')?([^;]+)/i)
    if (encoded?.[1]) {
        try {
            return decodeURIComponent(encoded[1].trim().replace(/^"|"$/g, ''))
        } catch {
            // Un `filename*` mal codificado no debe tumbar la descarga: cae al plano.
        }
    }
    const plain = header.match(/filename="?([^";]+)"?/i)
    return plain?.[1]?.trim() ?? null
}
