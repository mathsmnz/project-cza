import type { AxiosInstance } from "axios";
import type {
  Page,
  PasswordRecoveryRequest,
  PasswordResetRequest,
  PasswordRecoveryResponse,
  TokenValidationResponse,
} from "./types";

export const requestPasswordRecovery = async (
  api: AxiosInstance,
  request: PasswordRecoveryRequest,
): Promise<PasswordRecoveryResponse> => {
  try {
    const response = await api.post<PasswordRecoveryResponse>(
      "/api/recovery/v1/request",
      request,
    );
    return response.data;
  } catch (err) {
    console.error("Failed to request password recovery");
    throw err;
  }
};

export const fetchRecoveryToken = async (
  api: AxiosInstance,
  token: string,
): Promise<TokenValidationResponse> => {
  try {
    const response = await api.get<TokenValidationResponse>(
      `/api/recovery/v1/token`,
      {
        params: { token },
      },
    );
    return response.data;
  } catch (err) {
    console.error("Failed to fetch recovery token");
    throw err;
  }
};

export const validateRecoveryToken = async (
  api: AxiosInstance,
  token: string,
): Promise<boolean> => {
  return (
    await api.get<boolean>("/api/recovery/v1/validate", { params: { token } })
  ).data;
};

export const resetPassword = async (
  api: AxiosInstance,
  request: PasswordResetRequest,
): Promise<PasswordRecoveryResponse> => {
  try {
    const response = await api.post<PasswordRecoveryResponse>(
      "/api/recovery/v1/reset",
      request,
    );
    return response.data;
  } catch (err) {
    console.error("Failed to reset password");
    throw err;
  }
};

export const fetchAllPasswordRecoveries = async (
  api: AxiosInstance,
  page = 0,
  size = 10,
  sort = "email,asc",
): Promise<Page<PasswordRecoveryResponse>> => {
  const response = await api.get<Page<PasswordRecoveryResponse>>(
    "/api/recovery/v1/",
    {
      params: { page, size, sort },
    },
  );
  return response.data;
};

export const refreshRecoveryToken = async (
  api: AxiosInstance,
  token: string,
): Promise<PasswordRecoveryResponse> => {
  try {
    const response = await api.put<PasswordRecoveryResponse>(
      `/api/recovery/v1/${encodeURIComponent(token)}/refresh`,
    );
    return response.data;
  } catch (error) {
    console.error("Failed to refresh recovery token");
    throw error;
  }
};

export const revokeRecoveryRequest = async (
  api: AxiosInstance,
  token: string,
): Promise<void> => {
  try {
    await api.put<void>(`/api/recovery/v1/${encodeURIComponent(token)}/revoke`);
  } catch (error) {
    console.error("Failed to revoke recovery request");
    throw error;
  }
};

export const deleteRecoveryRequest = async (
  api: AxiosInstance,
  token: string,
): Promise<void> => {
  try {
    await api.delete<void>(`/api/recovery/v1/${encodeURIComponent(token)}`);
  } catch (error) {
    console.error("Failed to hard delete recovery request");
    throw error;
  }
};
