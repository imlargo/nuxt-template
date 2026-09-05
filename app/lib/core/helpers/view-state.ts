import { ref } from 'vue'
import { normalizeError } from '../errors'

export type AsyncViewState = 'idle' | 'loading' | 'success' | 'empty' | 'error'

/**
 * Máquina de estados explícita para vistas asíncronas — alternativa más completa
 * a `withLoading` (agrega el estado `empty`) y a llevar booleans en paralelo.
 *
 * Se instancia una por vista, nunca es un singleton:
 *
 * ```ts
 * const view = new ViewState()
 * const items = await view.run(() => service.list(), { isEmpty: (r) => r.length === 0 })
 * ```
 */
export class ViewState {
    private readonly _state = ref<AsyncViewState>('idle')
    private readonly _error = ref<string | null>(null)

    get state(): AsyncViewState {
        return this._state.value
    }

    get error(): string | null {
        return this._error.value
    }

    get isIdle(): boolean {
        return this._state.value === 'idle'
    }

    get isLoading(): boolean {
        return this._state.value === 'loading'
    }

    get isSuccess(): boolean {
        return this._state.value === 'success'
    }

    get isError(): boolean {
        return this._state.value === 'error'
    }

    get isEmpty(): boolean {
        return this._state.value === 'empty'
    }

    setLoading(): void {
        this._state.value = 'loading'
        this._error.value = null
    }

    setSuccess(): void {
        this._state.value = 'success'
        this._error.value = null
    }

    setError(err?: unknown): void {
        this._state.value = 'error'
        this._error.value = err != null ? normalizeError(err).getMessage() : 'Algo salió mal.'
    }

    setEmpty(): void {
        this._state.value = 'empty'
        this._error.value = null
    }

    reset(): void {
        this._state.value = 'idle'
        this._error.value = null
    }

    /** Orquesta una acción async completa: loading → success/empty/error. */
    async run<T>(
        action: () => Promise<T>,
        options?: { isEmpty?: (result: T) => boolean; onError?: (err: unknown) => void }
    ): Promise<T | null> {
        this.setLoading()
        try {
            const result = await action()
            if (options?.isEmpty?.(result)) this.setEmpty()
            else this.setSuccess()
            return result
        } catch (err) {
            this.setError(err)
            options?.onError?.(err)
            return null
        }
    }
}
