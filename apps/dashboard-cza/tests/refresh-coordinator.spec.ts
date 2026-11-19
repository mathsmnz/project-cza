import { afterEach, describe, expect, it, vi } from 'vitest'
import { coordinatedRefresh } from '../src/util/refreshCoordinator'

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

describe('refresh coordination', () => {
  it('coalesces concurrent callers into one request', async () => {
    let finish!: (value: string) => void
    const request = vi.fn(() => new Promise<string>(resolve => { finish = resolve }))
    const a = coordinatedRefresh(request)
    const b = coordinatedRefresh(request)
    finish('token')
    expect(await a).toBe('token')
    expect(await b).toBe('token')
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('retries conflicts using the browser cookie but never retries unauthorized', async () => {
    vi.useFakeTimers()
    const request = vi.fn().mockRejectedValueOnce({ response: { status: 409 } }).mockResolvedValue('new token')
    const result = coordinatedRefresh(request)
    await vi.runAllTimersAsync()
    expect(await result).toBe('new token')
    expect(request).toHaveBeenCalledTimes(2)
    const denied = vi.fn().mockRejectedValue({ response: { status: 401 } })
    await expect(coordinatedRefresh(denied)).rejects.toMatchObject({ response: { status: 401 } })
    expect(denied).toHaveBeenCalledTimes(1)
  })

  it('bounds conflict retries so a lost winning response cannot loop forever', async () => {
    vi.useFakeTimers()
    const request = vi.fn().mockRejectedValue({ response: { status: 409 } })
    const rejected = expect(coordinatedRefresh(request)).rejects.toMatchObject({ response: { status: 409 } })
    await vi.runAllTimersAsync()
    await rejected
    expect(request).toHaveBeenCalledTimes(4)
  })

  it('uses a shared Web Lock across separate coordinator instances', async () => {
    let tail = Promise.resolve()
    const lock = vi.fn((_name: string, work: () => Promise<unknown>) => {
      const next = tail.then(work)
      tail = next.then(() => undefined)
      return next
    })
    Object.defineProperty(navigator, 'locks', { configurable: true, value: { request: lock } })
    try {
      vi.resetModules()
      const otherTab = await import('../src/util/refreshCoordinator')
      const order: string[] = []
      await Promise.all([
        coordinatedRefresh(async () => { order.push('first'); await Promise.resolve(); order.push('done'); return 'a' }),
        otherTab.coordinatedRefresh(async () => { order.push('second'); return 'b' }),
      ])
      expect(order).toEqual(['first', 'done', 'second'])
      expect(lock.mock.calls.map(call => call[0])).toEqual(['cza-auth-refresh', 'cza-auth-refresh'])
    } finally {
      Reflect.deleteProperty(navigator, 'locks')
    }
  })
})
