import type { AxiosInstance } from "axios";
import type { LoginUserRequest, LoginResponse, RefreshResponse } from "./types";

export const apiLogin = async (
  api: AxiosInstance,
  credentials: LoginUserRequest,
): Promise<LoginResponse> => {
  try {
    const response = await api.post<LoginResponse>(
      "/api/auth/v1/login",
      credentials,
    );
    return response.data;
  } catch (err) {
    console.error("Login failed");
    throw err;
  }
};

export const apiLogout = async (api: AxiosInstance): Promise<void> => {
  try {
    await api.post("/api/auth/v1/logout");
  } catch (error) {
    console.error("Logout failed");
    // We don't re-throw here, as logout should clear state even if server fails
  }
};

export const apiRefresh = async (
  api: AxiosInstance,
): Promise<RefreshResponse> => {
  try {
    const response = await api.post<RefreshResponse>(
      "/api/auth/v1/refresh",
      {},
      {
        withCredentials: true,
      },
    );
    return response.data;
  } catch (error) {
    console.error("Token refresh failed");
    throw error;
  }
};
