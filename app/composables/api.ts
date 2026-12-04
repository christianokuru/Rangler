/** One API client for the whole app (see Section 8 of the spec): typed by the server routes. */
export const useApi = createUseFetch({ retry: 0, dedupe: 'defer' })

export interface ApiErrorData {
  code?: string
  fields?: Record<string, string>
  retryAfter?: number
  [key: string]: unknown
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly data: ApiErrorData) {
    super(message)
  }
}

function toApiError(error: unknown): never {
  const e = error as { status?: number, statusCode?: number, data?: { message?: string, data?: ApiErrorData } }
  const status = e?.status ?? e?.statusCode ?? 0
  const message = status === 0
    ? 'We couldn’t reach the store. Check your connection and try again.'
    : e?.data?.message ?? 'Something went wrong. Please try again.'
  throw new ApiError(message, status, e?.data?.data ?? {})
}

/** `$fetch` with consistent, user-readable errors. Same types as `$fetch`. */
export const api = ((request: Parameters<typeof $fetch>[0], options?: Parameters<typeof $fetch>[1]) =>
  $fetch(request, options).catch(toApiError)) as typeof $fetch

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.'
}
