/** Serializes non-cancellable engine work and rejects stale results before publication. */
export function createSession(cleanup: () => void) {
  let generation = 0
  let disposed = false
  let tail: Promise<unknown> = Promise.resolve()
  let disposal: Promise<void> | undefined
  function run<T>(work: () => Promise<T>): Promise<T> {
    const task = tail.then(() => {
      if (disposed) throw new Error('IFC viewer is disposed')
      return work()
    })
    tail = task.catch(() => {})
    return task
  }
  return {
    run,
    nextLoad() {
      const ticket = ++generation
      return () => !disposed && ticket === generation
    },
    get disposed() {
      return disposed
    },
    dispose() {
      if (!disposal) {
        disposed = true
        ++generation
        disposal = tail.then(cleanup)
      }
      return disposal
    },
  }
}
