import type { ApiErrorResponse } from '@/types/types'

export interface ExtractedApiError {
  message: string
  code?: string
  fieldErrors?: Record<string, string>
}

/**
 * Extracts a user-friendly error message and field-specific errors
 * from an Axios error or standard JavaScript Error.
 */
export function extractApiError(
  err: unknown,
  defaultMessage = 'Ocorreu um erro inesperado.',
): ExtractedApiError {
  if (err && typeof err === 'object' && 'response' in err) {
    const response = (err as any).response
    const data = response?.data as ApiErrorResponse | undefined
    if (data) {
      const fieldErrorsMap: Record<string, string> = {}
      if (Array.isArray(data.fieldErrors)) {
        for (const fe of data.fieldErrors) {
          if (fe.field && fe.message) {
            fieldErrorsMap[fe.field] = fe.message
          }
        }
      }

      let msg = data.message || defaultMessage
      if (data.fieldErrors && data.fieldErrors.length > 0) {
        const details = data.fieldErrors
          .map((fe) => (fe.field ? `${fe.field}: ${fe.message}` : fe.message))
          .join(', ')
        msg = `${data.message || 'Erro de validação'}: ${details}`
      }

      return {
        message: msg,
        code: data.code,
        fieldErrors: Object.keys(fieldErrorsMap).length > 0 ? fieldErrorsMap : undefined,
      }
    }
  }

  if (err instanceof Error && err.message) {
    return { message: err.message }
  }

  return { message: defaultMessage }
}
