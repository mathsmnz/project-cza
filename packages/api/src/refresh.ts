// Coalesce callers in this app; Web Locks serialize same-origin tabs. Different
// origins share cookies but not Web Locks, so the server returns a bounded 409 retry.
import { DEMO_MODE } from "./demo-mode";
let pending: Promise<unknown> | undefined;

export function coordinatedRefresh<T>(request: () => Promise<T>): Promise<T> {
  if (DEMO_MODE) return request();
  if (pending) return pending as Promise<T>;
  const run = async () => {
    for (let attempt = 0; ; attempt++) {
      try {
        return await request();
      } catch (error) {
        const status = (error as { response?: { status?: number } }).response
          ?.status;
        if (status !== 409 || attempt >= 3) throw error;
        await new Promise((resolve) =>
          setTimeout(resolve, 150 * (attempt + 1)),
        );
      }
    }
  };
  const work =
    typeof navigator !== "undefined" && navigator.locks
      ? navigator.locks.request("cza-auth-refresh", run)
      : run();
  pending = work.finally(() => {
    pending = undefined;
  });
  return pending as Promise<T>;
}
