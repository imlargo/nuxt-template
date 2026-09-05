/**
 * `BaseService` — clase base delgada para los servicios HTTP de cada feature.
 *
 * Desacoplada de auth: el token entra por constructor (un string fijo o una
 * closure `() => string | null`), nunca se lee de un store global aquí.
 *
 * @example
 * // Token fijo, resuelto al instanciar
 * const service = new ContactsService(accessToken)
 *
 * // Token diferido — se relee en cada request
 * const service = new ContactsService(() => useAuthToken().value)
 */
import { createApiClient } from './api'
import type { ApiClient, ApiOptions } from './api'

export type ServiceToken = string | (() => string | null)

export class BaseService {
    protected api: ApiClient
    private readonly token: ServiceToken

    /**
     * @param token   El token de la sesión, o una closure que lo relee.
     * @param client  Un `ApiClient` ya construido, para apuntar a otro backend o
     *                para inyectar un doble en tests.
     */
    constructor(token: ServiceToken = '', client?: ApiClient) {
        this.token = token
        // Cada servicio construye su propio ApiClient para que la closure de
        // getToken capture el token vigente de esta instancia.
        this.api = client ?? createApiClient({ getToken: () => this.resolveToken() })
    }

    protected resolveToken(): string {
        return (typeof this.token === 'function' ? this.token() : this.token) ?? ''
    }

    protected get<T>(endpoint: string, options?: ApiOptions): Promise<T | null> {
        return this.api.get<T>(endpoint, options)
    }

    protected options<T>(endpoint: string, options?: ApiOptions): Promise<T | null> {
        return this.api.options<T>(endpoint, options)
    }

    protected post<T, D = unknown>(
        endpoint: string,
        data?: D,
        options?: ApiOptions
    ): Promise<T | null> {
        return this.api.post<T, D>(endpoint, data, options)
    }

    protected put<T, D = unknown>(
        endpoint: string,
        data?: D,
        options?: ApiOptions
    ): Promise<T | null> {
        return this.api.put<T, D>(endpoint, data, options)
    }

    protected patch<T, D = unknown>(
        endpoint: string,
        data?: D,
        options?: ApiOptions
    ): Promise<T | null> {
        return this.api.patch<T, D>(endpoint, data, options)
    }

    protected delete<T, D = unknown>(
        endpoint: string,
        data?: D,
        options?: ApiOptions
    ): Promise<T | null> {
        return this.api.delete<T, D>(endpoint, data, options)
    }

    /** Descarga un archivo: el `Blob` y el nombre que declara `Content-Disposition`. */
    protected download(
        endpoint: string,
        options?: ApiOptions
    ): Promise<{ blob: Blob; filename: string | null }> {
        return this.api.download(endpoint, options)
    }

    /** El body sin leer, como stream. Para SSE o NDJSON. */
    protected stream(endpoint: string, options?: ApiOptions): Promise<ReadableStream<Uint8Array> | null> {
        return this.api.stream(endpoint, options)
    }
}
