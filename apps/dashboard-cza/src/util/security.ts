export function getSafeRedirectPath(value: unknown, fallback = '/'): string {
  if (typeof value !== 'string' || !value.startsWith('/')) return fallback

  try {
    const target = new URL(value, window.location.origin)
    if (target.origin !== window.location.origin) return fallback
    return `${target.pathname}${target.search}${target.hash}`
  } catch {
    return fallback
  }
}

export function getSingleQueryValue(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}
