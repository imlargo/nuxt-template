/**
 * Jerarquía de errores de la capa de servicios (`lib/core`).
 *
 * Agnóstica del backend: nada aquí sabe de la forma concreta de un body de
 * error. La traducción desde lo que lanza el cliente HTTP (`AirError`) vive en
 * `lib/core/api/errors.ts`, que es el único módulo que conoce ambos lados.
 */

export type ErrorCode =
    | 'NETWORK'
    | 'TIMEOUT'
    | 'ABORTED'
    | 'UNAUTHORIZED'
    | 'FORBIDDEN'
    | 'NOT_FOUND'
    | 'CONFLICT'
    | 'BAD_REQUEST'
    | 'VALIDATION'
    | 'RATE_LIMITED'
    | 'SERVER_ERROR'
    | 'UNKNOWN'

const MESSAGES: Record<ErrorCode, string> = {
    NETWORK: 'Error de red. Revisa tu conexión.',
    TIMEOUT: 'La solicitud tardó demasiado.',
    ABORTED: 'La solicitud fue cancelada.',
    UNAUTHORIZED: 'Necesitas iniciar sesión para continuar.',
    FORBIDDEN: 'No tienes permiso para hacer esto.',
    NOT_FOUND: 'No se encontró el recurso solicitado.',
    CONFLICT: 'Esto entra en conflicto con datos existentes.',
    BAD_REQUEST: 'La solicitud no es válida.',
    VALIDATION: 'Revisa el formulario, hay campos con errores.',
    RATE_LIMITED: 'Demasiadas solicitudes. Intenta de nuevo en un momento.',
    SERVER_ERROR: 'Algo salió mal de nuestro lado.',
    UNKNOWN: 'Ocurrió un error inesperado.'
}

/**
 * `status` legible (el que viaja en `ApiError.status`) → `ErrorCode`.
 *
 * Se consulta con el `status` del body cuando el backend manda uno, y si no,
 * con el que `lib/core/api/errors.ts` deriva del código HTTP.
 */
const STATUS_TO_CODE: Record<string, ErrorCode> = {
    NETWORK_ERROR: 'NETWORK',
    TIMEOUT: 'TIMEOUT',
    ABORTED: 'ABORTED',
    BAD_REQUEST: 'BAD_REQUEST',
    BIND_JSON: 'BAD_REQUEST',
    UNAUTHORIZED: 'UNAUTHORIZED',
    FORBIDDEN: 'FORBIDDEN',
    NOT_FOUND: 'NOT_FOUND',
    CONFLICT: 'CONFLICT',
    UNPROCESSABLE_ENTITY: 'VALIDATION',
    VALIDATION: 'VALIDATION',
    TOO_MANY_REQUESTS: 'RATE_LIMITED',
    INTERNAL_SERVER_ERROR: 'SERVER_ERROR',
    BAD_GATEWAY: 'SERVER_ERROR',
    SERVICE_UNAVAILABLE: 'SERVER_ERROR',
    GATEWAY_TIMEOUT: 'SERVER_ERROR'
}

export class AppError extends Error {
    readonly code: ErrorCode

    constructor(message: string, code: ErrorCode = 'UNKNOWN') {
        super(message)
        this.name = 'AppError'
        this.code = code
    }

    /** El mensaje del backend si lo hay; si no, el genérico del `code`. */
    getMessage(): string {
        return this.message.trim() || MESSAGES[this.code]
    }

    is(code: ErrorCode): boolean {
        return this.code === code
    }

    isAuth(): boolean {
        return this.code === 'UNAUTHORIZED' || this.code === 'FORBIDDEN'
    }

    isNetwork(): boolean {
        return this.code === 'NETWORK' || this.code === 'TIMEOUT' || this.code === 'ABORTED'
    }

    /** `true` si reintentar tiene sentido: el fallo fue transitorio, no del caller. */
    isTransient(): boolean {
        return this.isNetwork() || this.code === 'SERVER_ERROR' || this.code === 'RATE_LIMITED'
    }
}

/**
 * El request que disparó el error: para logs y debugging, nunca para lógica de
 * negocio (esa vive en `code`/`status`/`payload`). Mismo criterio que
 * `error.request` en `air`.
 */
export interface ApiErrorRequestContext {
    url: string
    method: string
}

export interface ApiErrorOptions {
    request?: ApiErrorRequestContext
    /** El error original: el `TypeError` de `fetch`, el `DOMException` del `AbortSignal`, etc. */
    cause?: unknown
}

export class ApiError extends AppError {
    /** Código HTTP. `0` cuando nunca llegó una respuesta (red caída, timeout, abort). */
    readonly httpCode: number
    readonly status: string
    /** El body de error crudo, tal como lo mandó el backend. */
    readonly payload?: Record<string, unknown>
    readonly request?: ApiErrorRequestContext

    constructor(
        httpCode: number,
        status: string,
        message: string,
        payload?: Record<string, unknown>,
        options?: ApiErrorOptions
    ) {
        super(message, STATUS_TO_CODE[status] ?? 'UNKNOWN')
        this.name = 'ApiError'
        this.httpCode = httpCode
        this.status = status
        this.payload = payload
        this.request = options?.request
        if (options?.cause !== undefined) this.cause = options.cause
    }

    /** Reconoce un objeto con forma de error de API que cruzó un límite serializado. */
    static isShape(err: unknown): err is { status: string; message: string; code?: number } {
        return (
            typeof err === 'object' &&
            err !== null &&
            typeof (err as Record<string, unknown>).status === 'string' &&
            typeof (err as Record<string, unknown>).message === 'string'
        )
    }
}

export class ValidationError extends AppError {
    readonly fields: Record<string, string>

    constructor(fields: Record<string, string>, message = 'Revisa el formulario, hay campos con errores.') {
        super(message, 'VALIDATION')
        this.name = 'ValidationError'
        this.fields = fields
    }

    getField(field: string): string | undefined {
        return this.fields[field]
    }

    /** Construye un ValidationError desde `{ email: ['Requerido'], name: 'Requerido' }`. */
    static fromRecord(record: Record<string, unknown>): ValidationError {
        const fields: Record<string, string> = {}
        for (const [key, value] of Object.entries(record)) {
            if (typeof value === 'string') fields[key] = value
            else if (Array.isArray(value) && value.length) fields[key] = String(value[0])
        }
        return new ValidationError(fields)
    }
}

export function normalizeError(err: unknown): AppError {
    if (err instanceof AppError) return err
    if (ApiError.isShape(err)) {
        return new ApiError(
            (err as { code?: number }).code ?? 0,
            err.status,
            err.message,
            (err as { payload?: Record<string, unknown> }).payload
        )
    }
    if (err instanceof Error) return new AppError(err.message)
    return new AppError(String(err))
}

export function getErrorMessage(err: unknown): string {
    return normalizeError(err).getMessage()
}
