import type { AxiosInstance } from "axios";
import type {
  Page,
  UserCreationRequest,
  CompleteRegistrationRequest,
  InvitationResponse,
  UserResponse,
} from "./types";

export const inviteUser = async (
  api: AxiosInstance,
  request: UserCreationRequest,
): Promise<InvitationResponse> => {
  try {
    const response = await api.post<InvitationResponse>(
      "/api/users/v1/registration/invitations",
      request,
    );
    return response.data;
  } catch (error) {
    console.error("Failed to invite user:", error);
    throw error;
  }
};

export const getInvitationByToken = async (
  api: AxiosInstance,
  token: string,
): Promise<InvitationResponse> => {
  try {
    const response = await api.get<InvitationResponse>(
      "/api/users/v1/registration/invitations/invite",
      {
        params: { token },
      },
    );
    return response.data;
  } catch (error) {
    console.error("Failed to fetch invitation by token");
    throw error;
  }
};

export const completeRegistration = async (
  api: AxiosInstance,
  token: string,
  request: CompleteRegistrationRequest,
): Promise<UserResponse> => {
  try {
    const response = await api.post<UserResponse>(
      `/api/users/v1/registration/${encodeURIComponent(token)}`,
      request,
    );
    return response.data;
  } catch (error) {
    console.error("Failed to complete registration");
    throw error;
  }
};

export const revokeInvitation = async (
  api: AxiosInstance,
  token: string,
): Promise<InvitationResponse> => {
  try {
    const response = await api.put<InvitationResponse>(
      `/api/users/v1/registration/invitations/${encodeURIComponent(token)}/revoke`,
    );
    return response.data;
  } catch (error) {
    console.error("Failed to revoke invitation");
    throw error;
  }
};

export const deleteInvitation = async (
  api: AxiosInstance,
  token: string,
): Promise<void> => {
  try {
    await api.delete(
      `/api/users/v1/registration/invitations/${encodeURIComponent(token)}`,
    );
  } catch (error) {
    console.error("Failed to delete invitation");
    throw error;
  }
};

export const refreshInvitation = async (
  api: AxiosInstance,
  token: string,
): Promise<InvitationResponse> => {
  try {
    const response = await api.put<InvitationResponse>(
      `/api/users/v1/registration/invitations/${encodeURIComponent(token)}/refresh`,
    );
    return response.data;
  } catch (error) {
    console.error("Failed to refresh invitation");
    throw error;
  }
};

export const fetchInvitations = async (
  api: AxiosInstance,
  page = 0,
  size = 10,
  sort = "createdAt,desc",
): Promise<Page<InvitationResponse>> => {
  try {
    const response = await api.get<Page<InvitationResponse>>(
      "/api/users/v1/registration/invitations",
      {
        params: { page, size, sort },
      },
    );
    return response.data;
  } catch (error) {
    console.error("Failed to fetch invitations:", error);
    throw error;
  }
};
