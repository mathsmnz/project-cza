import type { AxiosInstance } from "axios";
import type { Page, UserResponse, UpdateUserRequest } from "./types";

export const fetchUserInfo = async (
  api: AxiosInstance,
  page = 0,
  size = 10,
  sort = "name,asc",
): Promise<Page<UserResponse>> => {
  try {
    const response = await api.get<Page<UserResponse>>(`/api/users/v1/`, {
      params: { page, size, sort },
    });
    return response.data;
  } catch (err) {
    console.error("Failed to fetch users:", err);
    throw err;
  }
};

export const updateUser = async (
  api: AxiosInstance,
  userInfo: UserResponse,
): Promise<UserResponse> => {
  const request: UpdateUserRequest = {
    username: userInfo.username,
    name: userInfo.name,
    lastName: userInfo.lastName,
    email: userInfo.email,
    userType: userInfo.role,
  };
  return (
    await api.put<UserResponse>(
      `/api/users/v1/${encodeURIComponent(userInfo.id)}`,
      request,
    )
  ).data;
};

export const deleteUser = async (
  api: AxiosInstance,
  userId: string,
  verificationCode: string,
): Promise<void> => {
  try {
    // The controller expects a JSON body: { "verificationCode": "..." }
    await api.post<void>(`/api/users/v1/${encodeURIComponent(userId)}/delete`, {
      verificationCode,
    });
  } catch (error) {
    console.error(
      `Failed to delete user "${encodeURIComponent(userId)}":`,
      error,
    );
    throw error;
  }
};

export const fetchConfirmationKey = async (
  api: AxiosInstance,
  userId: string,
): Promise<string> => {
  const response = await api.get<string>(
    `/api/users/v1/${encodeURIComponent(userId)}/key`,
  );
  return response.data;
};
