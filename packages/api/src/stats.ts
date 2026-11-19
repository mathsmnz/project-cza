import type { AxiosInstance } from "axios";
import type { PlatformStats } from "./types";

export const fetchPlatformStats = async (
  api: AxiosInstance,
): Promise<PlatformStats> => {
  try {
    const response = await api.get<PlatformStats>("/api/stats/v1/platform");
    return response.data;
  } catch (err) {
    console.error("Failed to fetch stats:", err);
    throw err;
  }
};

export const forceRefreshPlatformStats = async (
  api: AxiosInstance,
): Promise<PlatformStats> => {
  try {
    const response = await api.post<PlatformStats>(
      "/api/stats/v1/platform/refresh",
    );
    return response.data;
  } catch (err) {
    console.error("Failed to force refresh stats:", err);
    throw err;
  }
};
