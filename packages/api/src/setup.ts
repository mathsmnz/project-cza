import type { AxiosInstance } from "axios";
import type {
  UserResponse,
  SetupStatusResponse,
  SetupUserRequest,
} from "./types";

export const getSetupStatus = async (
  api: AxiosInstance,
): Promise<SetupStatusResponse> => {
  try {
    const response = await api.get<SetupStatusResponse>(
      "/api/users/v1/management/setup/status",
    );
    return response.data;
  } catch (error) {
    console.error("Failed to get setup status");
    throw error;
  }
};

export const executeSetup = async (
  api: AxiosInstance,
  request: SetupUserRequest,
  setupSecret?: string,
): Promise<UserResponse> => {
  try {
    const headers: Record<string, string> = {};
    if (setupSecret && setupSecret.trim().length > 0) {
      headers["X-Setup-Secret"] = setupSecret.trim();
    }
    const response = await api.post<UserResponse>(
      "/api/users/v1/management/seed",
      request,
      {
        headers,
      },
    );
    return response.data;
  } catch (error) {
    console.error("Failed to execute setup");
    throw error;
  }
};
