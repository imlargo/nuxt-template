/**
 * Punto de entrada público de la capa de infraestructura.
 * Ver `README.md` en esta carpeta para el contrato y las reglas de import.
 */

// Cliente HTTP
export { ApiClient, createApiClient, createInternalApiClient, expectBody } from './api'
export type { ApiOptions, ApiClientOptions, AuthScheme } from './api'

// Errores: la jerarquía vive en `./errors`; la traducción desde `air`, en `./api/errors`.
export { AppError, ApiError, ValidationError, normalizeError, getErrorMessage } from './errors'
export type { ErrorCode, ApiErrorRequestContext, ApiErrorOptions } from './errors'
export { isApiErrorResponse, toApiError, toFieldErrors } from './api/errors'

// Clase base de servicios
export { BaseService } from './service'
export type { ServiceToken } from './service'

// Helpers de estado async
export { withLoading, ViewState } from './helpers'
export type { LoadingState, AsyncViewState } from './helpers'
