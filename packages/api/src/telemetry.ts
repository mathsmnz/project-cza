import type { AxiosInstance, AxiosError } from "axios";
import type { TelemetryData, CreateTelemetryRequest } from "./types";

export const createTelemetry = async (
  api: AxiosInstance,
  request: CreateTelemetryRequest,
): Promise<TelemetryData> => {
  try {
    const response = await api.post<TelemetryData>(
      "/api/telemetry/v1",
      request,
    );
    return response.data;
  } catch (error) {
    const err = error as AxiosError;
    console.error(
      `Failed to create telemetry record for user ${request.userId}:`,
      err,
    );
    throw err;
  }
};

export const completeTelemetry = async (
  api: AxiosInstance,
  request: CreateTelemetryRequest,
): Promise<TelemetryData> => {
  const response = await api.post<TelemetryData>(
    "/api/telemetry/v1/complete",
    request,
  );
  return response.data;
};

export const getAllTelemetry = async (
  api: AxiosInstance,
): Promise<TelemetryData[]> => {
  try {
    const response = await api.get<TelemetryData[]>("/api/telemetry/v1");
    return response.data;
  } catch (error) {
    console.error("Failed to fetch telemetry records:", error);
    throw error;
  }
};

export const getTelemetryById = async (
  api: AxiosInstance,
  id: number,
): Promise<TelemetryData> => {
  try {
    const response = await api.get<TelemetryData>(`/api/telemetry/v1/${id}`);
    return response.data;
  } catch (error) {
    console.error(`Failed to fetch telemetry record with ID "${id}":`, error);
    throw error;
  }
};

export const getTelemetryByUserId = async (
  api: AxiosInstance,
  userId: string,
): Promise<TelemetryData[]> => {
  try {
    const response = await api.get<TelemetryData[]>(
      `/api/telemetry/v1/user/${encodeURIComponent(userId)}`,
    );
    return response.data;
  } catch (error) {
    console.error(
      `Failed to fetch telemetry records for user "${encodeURIComponent(userId)}":`,
      error,
    );
    throw error;
  }
};
