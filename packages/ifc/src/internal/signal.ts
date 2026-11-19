export function signal<T>(initial: T) {
  let value = initial
  const listeners = new Set<(value: T) => void>()
  return {
    get value() {
      return value
    },
    set value(next: T) {
      value = next
      for (const listener of listeners) listener(next)
    },
    subscribe(listener: (value: T) => void) {
      listeners.add(listener)
      listener(value)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}
export type Signal<T> = ReturnType<typeof signal<T>>
export type Readable<T> = Pick<Signal<T>, 'subscribe'> & { readonly value: T }
