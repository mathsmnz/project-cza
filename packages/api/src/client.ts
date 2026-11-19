import axios from "axios";
import { DEMO_MODE } from "./demo-mode";

export interface AuthAdapter<User = unknown> {
  accessToken: string | null;
  user: User | null;
  setAccessToken(token: string | null): void;
  setUser(user: User | null): void;
  refresh(): Promise<string>;
  logout(): Promise<void>;
}

export const PUBLIC_ENDPOINTS = [
  "/api/users/v1/management/setup/status",
  "/api/users/v1/management/seed",
  "/api/users/v1/management/setup",
  "/api/projects/v1/seed",
  "/api/auth/v1/login",
  "/api/auth/v1/refresh",
  "/api/auth/v1/logout",
  "/api/recovery/v1/token",
  "/api/recovery/v1/validate",
  "/api/recovery/v1/reset",
];

// Compare pathnames, never substrings in query strings or protected resource IDs.
export function isPublicEndpoint(url?: string, method?: string): boolean {
  if (!url) return false;
  const path = new URL(url, "http://cza.local/").pathname;
  if (PUBLIC_ENDPOINTS.includes(path)) return true;
  if (path === "/api/users/v1/registration/invitations/invite") {
    return !method || method.toUpperCase() === "GET";
  }
  return (
    (!method || method.toUpperCase() === "POST") &&
    /^\/api\/users\/v1\/registration\/(?!invitations$)[^/]+$/.test(path)
  );
}

export function createHttpClient(baseURL?: string) {
  return axios.create({
    ...(DEMO_MODE ? { adapter: async (config) => {
      const { demoAdapter } = await import("./demo/adapter");
      return demoAdapter(config);
    } } : {}),
    baseURL,
    allowAbsoluteUrls: false,
    withCredentials: true,
    headers: { "X-Requested-With": "XMLHttpRequest" },
  });
}

export const SYNC_STORAGE_KEY = "cza_latest_token_sync";
export const AUTH_CHANNEL_NAME = "cza_auth_channel";

export function createApiClient<User>(
  baseURL: string | undefined,
  getAuth: () => AuthAdapter<User>,
) {
  if (DEMO_MODE) {
    return {
      api: createHttpClient(),
      synchronizedTokenRefresh: () => getAuth().refresh(),
      dispose: () => {},
    };
  }
  let authChannel: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== "undefined") {
      authChannel = new BroadcastChannel(AUTH_CHANNEL_NAME);
      authChannel.onmessage = (event) => {
        const data = event.data;
        if (data?.type === "REFRESH_SUCCESS" && data.token) {
          const auth = getAuth();
          auth.setAccessToken(data.token);
          if (data.user) auth.setUser(data.user);
        } else if (data?.type === "LOGOUT") {
          const auth = getAuth();
          auth.setAccessToken(null);
          auth.setUser(null);
        }
      };
    }
  } catch {}

  function broadcastAuth(data: any) {
    try {
      authChannel?.postMessage(data);
    } catch {}
  }

  async function performRefreshFlow(failedToken?: string): Promise<string> {
    const auth = getAuth();

    // 1. Check if in-memory store was already updated
    if (failedToken && auth.accessToken && auth.accessToken !== failedToken) {
      return auth.accessToken;
    }

    // 2. Check cross-tab sync storage
    try {
      const raw = localStorage.getItem(SYNC_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const isFresh =
          Date.now() - parsed.timestamp >= 0 &&
          Date.now() - parsed.timestamp < 10000;
        if (parsed.token && parsed.token !== failedToken && isFresh) {
          auth.setAccessToken(parsed.token);
          if (parsed.user) auth.setUser(parsed.user);
          return parsed.token;
        }
      }
    } catch {}

    // 3. Perform backend refresh
    const newToken = await auth.refresh();

    // 4. Update cross-tab sync storage
    try {
      localStorage.setItem(
        SYNC_STORAGE_KEY,
        JSON.stringify({
          token: newToken,
          user: auth.user,
          timestamp: Date.now(),
        }),
      );
    } catch {}

    // 5. Broadcast to other tabs
    broadcastAuth({
      type: "REFRESH_SUCCESS",
      token: newToken,
      user: auth.user,
    });

    return newToken;
  }

  async function synchronizedTokenRefresh(
    failedToken?: string,
  ): Promise<string> {
    if (
      typeof navigator !== "undefined" &&
      "locks" in navigator &&
      navigator.locks?.request
    ) {
      return navigator.locks.request("cza_token_refresh", async () => {
        return performRefreshFlow(failedToken);
      });
    }
    return performRefreshFlow(failedToken);
  }

  type QueueItem = {
    resolve: (token: string) => void;
    reject: (error: any) => void;
  };

  const api = createHttpClient(baseURL);

  let isRefreshing = false;
  let refreshQueue: QueueItem[] = [];

  function processQueue(error: any, token: string | null = null) {
    refreshQueue.forEach((item) => {
      if (error) item.reject(error);
      else item.resolve(token!);
    });
    refreshQueue = [];
  }

  api.interceptors.request.use(
    (config) => {
      try {
        if (isPublicEndpoint(config.url, config.method)) {
          if (config.headers?.Authorization) {
            delete config.headers.Authorization;
          }
          return config;
        }
        const auth = getAuth();
        if (auth.accessToken) {
          config.headers = config.headers || {};
          config.headers.Authorization = `Bearer ${auth.accessToken}`;
        }
      } catch {}
      return config;
    },
    (error) => Promise.reject(error),
  );

  api.interceptors.response.use(
    (r) => r,
    async (error) => {
      const originalRequest = error.config;
      if (
        !originalRequest ||
        !error.response ||
        error.response.status !== 401
      ) {
        return Promise.reject(error);
      }
      // Prevent deadlock if the refresh token itself has expired or if endpoint is public
      if (isPublicEndpoint(originalRequest?.url, originalRequest?.method)) {
        return Promise.reject(error);
      }
      if (originalRequest?._retry) {
        return Promise.reject(error);
      }
      originalRequest._retry = true;
      const auth = getAuth();
      const failedToken = originalRequest?.headers?.Authorization
        ? String(originalRequest.headers.Authorization).replace(
            /^Bearer\s+/i,
            "",
          )
        : auth.accessToken || undefined;

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          refreshQueue.push({
            resolve: (token) => {
              originalRequest.headers = originalRequest.headers || {};
              originalRequest.headers.Authorization = `Bearer ${token}`;
              resolve(api(originalRequest));
            },
            reject: (err) => reject(err),
          });
        });
      }
      isRefreshing = true;
      try {
        const newToken = await synchronizedTokenRefresh(failedToken);
        processQueue(null, newToken);
        originalRequest.headers = originalRequest.headers || {};
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return api(originalRequest);
      } catch (err) {
        processQueue(err, null);
        try {
          localStorage.removeItem(SYNC_STORAGE_KEY);
        } catch {}
        broadcastAuth({ type: "LOGOUT" });
        await auth.logout();
        return Promise.reject(err);
      } finally {
        isRefreshing = false;
      }
    },
  );

  return { api, synchronizedTokenRefresh, dispose: () => authChannel?.close() };
}
