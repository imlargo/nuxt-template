/**
 * Puente entre lo que lanza el cliente HTTP (`AirError`) y la jerarquía de
 * errores de la app (`ApiError`). Es el único módulo que conoce las dos formas:
 * ni `lib/core/errors` sabe de `air`, ni los servicios ven un `AirError`.
 */
import { isAirError } from '@imlargo/air'
import { ApiError } from '../errors'

export {
    AppError,
    ApiError,
    ValidationError,
    normalizeError,
    getErrorMessage
} from '../errors'
export type { ErrorCode, ApiErrorRequestContext, ApiErrorOptions } from '../errors'

/** Código HTTP → el `status` legible que guarda `ApiError.status`. */
const HTTP_TO_STATUS: Record<number, string> = {
    400: 'BAD_REQUEST',
    401: 'UNAUTHORIZED',
    403: 'FORBIDDEN',
    404: 'NOT_FOUND',
    405: 'METHOD_NOT_ALLOWED',
    409: 'CONFLICT',
    410: 'GONE',
    422: 'UNPROCESSABLE_ENTITY',
    429: 'TOO_MANY_REQUESTS',
    500: 'INTERNAL_SERVER_ERROR',
    502: 'BAD_GATEWAY',
    503: 'SERVICE_UNAVAILABLE',
    504: 'GATEWAY_TIMEOUT'
}

function statusFromHttp(httpCode: number): string {
    const known = HTTP_TO_STATUS[httpCode]
    if (known) return known
    if (httpCode >= 500) return 'INTERNAL_SERVER_ERROR'
    if (httpCode >= 400) return 'BAD_REQUEST'
    return 'UNKNOWN_ERROR'
}

/**
 * Distingue un timeout de un abort explícito de una caída de red. `air` no deja
 * `status` cuando nunca llegó una respuesta, así que la señal está en `cause`
 * (el `DOMException` real) y, como respaldo, en el sufijo del mensaje.
 */
function statusFromFailure(error: { message: string; cause?: unknown }): string {
    const name = (error.cause as { name?: string } | undefined)?.name
    if (name === 'TimeoutError' || error.message.endsWith('timed out')) return 'TIMEOUT'
    if (name === 'AbortError' || error.message.endsWith('was aborted')) return 'ABORTED'
    return 'NETWORK_ERROR'
}

/** `true` si el valor tiene forma de body de error de API (o de `ApiError` serializado). */
export function isApiErrorResponse(err: unknown): boolean {
    return ApiError.isShape(err)
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : undefined
}

/**
 * Busca el primer mensaje legible dentro de un valor de error: un string, un
 * array de strings (`["msg"]`, la forma de `non_field_errors` y de los errores
 * por campo), o un array de objetos campo→mensajes (`[{ email: ["msg"] }]`).
 */
function firstErrorMessage(value: unknown): string | undefined {
    if (typeof value === 'string') return value || undefined
    if (Array.isArray(value)) {
        for (const item of value) {
            const message = firstErrorMessage(item)
            if (message) return message
        }
        return undefined
    }
    const record = asRecord(value)
    if (!record) return undefined
    for (const nested of Object.values(record)) {
        const message = firstErrorMessage(nested)
        if (message) return message
    }
    return undefined
}

/**
 * El mensaje de negocio suele venir dentro de `errors`/`non_field_errors`, no en
 * `detail`/`title` — esos son boilerplate genérico del wrapper de validación.
 * Por eso se buscan en ese orden.
 */
function messageFromPayload(payload: Record<string, unknown> | undefined): string | undefined {
    if (!payload) return undefined
    return (
        (typeof payload.message === 'string' ? payload.message : undefined) ||
        firstErrorMessage(payload.errors) ||
        firstErrorMessage(payload.non_field_errors) ||
        (typeof payload.detail === 'string' ? payload.detail : undefined) ||
        (typeof payload.error === 'string' ? payload.error : undefined) ||
        (typeof payload.title === 'string' ? payload.title : undefined)
    )
}

/**
 * Normaliza cualquier cosa lanzada por el cliente HTTP a `ApiError`.
 *
 * Preserva el body crudo del backend en `payload`, el request que lo disparó en
 * `request` y el error original en `cause` — un parser de errores específico del
 * contrato real del backend sigue teniendo todo lo que necesita.
 */
export function toApiError(err: unknown): ApiError {
    if (err instanceof ApiError) return err

    if (isAirError(err)) {
        const request = { url: err.request.url, method: err.request.method }

        // Sin `status` nunca llegó una respuesta: red, timeout o abort.
        if (err.status === undefined) {
            const status = statusFromFailure(err)
            return new ApiError(0, status, err.message, undefined, { request, cause: err.cause })
        }

        const payload = asRecord(err.data)
        const status =
            (typeof payload?.status === 'string' ? payload.status : undefined) ??
            statusFromHttp(err.status)
        const message =
            messageFromPayload(payload) ||
            (typeof err.data === 'string' ? err.data : '') ||
            err.statusText ||
            err.message

        return new ApiError(err.status, status, message, payload, { request, cause: err.cause })
    }

    if (ApiError.isShape(err)) {
        return new ApiError(
            (err as { code?: number }).code ?? 0,
            err.status,
            err.message,
            (err as { payload?: Record<string, unknown> }).payload
        )
    }

    const message = err instanceof Error ? err.message : String(err)
    return new ApiError(0, 'UNKNOWN_ERROR', message, undefined, { cause: err })
}

/**
 * Extrae los errores por campo de un 400/422, normalizados a `campo → mensajes`.
 * Vacío cuando el error no trae ninguno.
 */
export function toFieldErrors(err: unknown): Record<string, string[]> {
    const errors = asRecord(toApiError(err).payload?.errors)
    if (!errors) return {}
    return Object.fromEntries(
        Object.entries(errors).map(([field, value]) => [
            field,
            Array.isArray(value) ? value.map(String) : [String(value)]
        ])
    )
}
