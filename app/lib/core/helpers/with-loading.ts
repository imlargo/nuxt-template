import { getErrorMessage, normalizeError, type AppError } from '../errors'

export interface LoadingState {
    loading: boolean
    error: string | null
}

/**
 * Orquesta el ciclo loading/error de una acción async sobre un estado reactivo.
 *
 * `state` debe ser un objeto reactivo de Vue — se muta por referencia.
 *
 * @example
 * const state = reactive<LoadingState>({ loading: false, error: null })
 * await withLoading(state, () => service.list(), (err) => {
 *     if (err.isAuth()) navigateTo('/login')
 * })
 */
export async function withLoading<T>(
    state: LoadingState,
    action: () => Promise<T>,
    onError?: (err: AppError) => void
): Promise<T> {
    state.loading = true
    state.error = null
    try {
        return await action()
    } catch (err) {
        const error = normalizeError(err)
        state.error = getErrorMessage(err)
        onError?.(error)
        throw error
    } finally {
        state.loading = false
    }
}
