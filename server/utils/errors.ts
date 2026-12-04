import type { H3Event } from 'h3'
import type { z } from 'zod'

export type ErrorCode
  = | 'VALIDATION'
    | 'UNAUTHENTICATED'
    | 'FORBIDDEN'
    | 'NOT_FOUND'
    | 'CONFLICT'
    | 'OUT_OF_STOCK'
    | 'PRICE_CHANGED'
    | 'CART_EMPTY'
    | 'DISCOUNT_INVALID'
    | 'RATE_LIMITED'
    | 'PAYMENT_ERROR'
    | 'BAD_ORIGIN'
    | 'SERVICE_UNAVAILABLE'

const STATUS: Record<ErrorCode, number> = {
  VALIDATION: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  OUT_OF_STOCK: 409,
  PRICE_CHANGED: 409,
  CART_EMPTY: 409,
  DISCOUNT_INVALID: 422,
  RATE_LIMITED: 429,
  PAYMENT_ERROR: 502,
  BAD_ORIGIN: 403,
  SERVICE_UNAVAILABLE: 503,
}

/** The one error type thrown by services. Route handlers turn it into an HTTP error. */
export class AppError extends Error {
  readonly status: number
  constructor(readonly code: ErrorCode, message: string, readonly data?: Record<string, unknown>) {
    super(message)
    this.status = STATUS[code]
  }
}

export function toHttpError(error: AppError) {
  return createError({
    statusCode: error.status,
    statusMessage: error.code,
    message: error.message,
    data: { code: error.code, ...error.data },
  })
}

function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = issue.path.join('.') || '_'
    out[key] ??= issue.message
  }
  return out
}

export async function readValid<T extends z.ZodType>(event: H3Event, schema: T): Promise<z.output<T>> {
  let body: unknown
  try {
    body = await readBody(event)
  }
  catch {
    throw new AppError('VALIDATION', 'The request body is not valid JSON')
  }
  const result = schema.safeParse(body ?? {})
  if (!result.success) throw new AppError('VALIDATION', 'Please check the highlighted fields', { fields: fieldErrors(result.error) })
  return result.data
}

export function queryValid<T extends z.ZodType>(event: H3Event, schema: T): z.output<T> {
  const result = schema.safeParse(getQuery(event))
  if (!result.success) throw new AppError('VALIDATION', 'Invalid query', { fields: fieldErrors(result.error) })
  return result.data
}

export function paramValid<T extends z.ZodType>(event: H3Event, name: string, schema: T): z.output<T> {
  const result = schema.safeParse(getRouterParam(event, name))
  if (!result.success) throw new AppError('NOT_FOUND', 'Not found')
  return result.data
}

/**
 * Error boundary for route handlers: AppErrors become typed HTTP errors, database outages become a
 * friendly 503, and nothing else leaks internals (stack traces are stripped by Nitro in production).
 */
export function withErrors<T>(handler: (event: H3Event) => Promise<T> | T) {
  return async (event: H3Event): Promise<T> => {
    try {
      return await handler(event)
    }
    catch (error) {
      if (error instanceof AppError) throw toHttpError(error)
      if (isDbUnavailable(error)) {
        throw toHttpError(new AppError('SERVICE_UNAVAILABLE', 'We can’t reach our database right now. Nothing was charged. Please try again in a minute.'))
      }
      throw error
    }
  }
}

export function defineApiHandler<T>(handler: (event: H3Event) => Promise<T> | T) {
  return defineEventHandler(withErrors(handler))
}

function isDbUnavailable(error: unknown): boolean {
  const code = (error as { code?: string })?.code
  const message = String((error as { message?: string })?.message ?? '')
  if (code === 'ECONNREFUSED' || code === '57P01' || code === '53300') return true
  return /connection (terminated|refused|timeout)|timeout exceeded when trying to connect/i.test(message)
}
