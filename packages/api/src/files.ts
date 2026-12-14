import type { AxiosInstance, AxiosError } from "axios";
import type { FileResponse } from "./types";

export async function listSpaceArchives(api: AxiosInstance, projectId: string) {
  const { data } = await api.get<string[]>(
    `/api/files/v1/${encodeURIComponent(projectId)}/spaces/archives`,
  );
  return data;
}

export const uploadProjectFile = async (
  api: AxiosInstance,
  file: File,
  projectId: string,
  userId?: string,
): Promise<FileResponse> => {
  try {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("projectId", projectId);
    if (userId) formData.append("userId", userId);

    const response = await api.post<FileResponse>("/api/files/v1/", formData);

    return response.data;
  } catch (error) {
    const err = error as AxiosError;
    console.error(
      `Failed to upload file "${file.name}" for project ${encodeURIComponent(projectId)}:`,
      err,
    );
    throw err;
  }
};

export const downloadProjectFile = async (
  api: AxiosInstance,
  projectId: string,
  filename: string,
): Promise<Blob> => {
  try {
    const response = await api.get<Blob>(
      `/api/files/v1/${encodeURIComponent(projectId)}/${encodeURIComponent(filename)}`,
      {
        responseType: "blob", // ensures Axios treats it as a binary file
      },
    );

    return response.data;
  } catch (error) {
    const err = error as AxiosError;
    if (err.response?.status !== 404) {
      console.error(
        `Failed to download file "${filename}" for project ${encodeURIComponent(projectId)}:`,
        err,
      );
    }
    throw err;
  }
};

// The caller owns the object URL and must revoke it when no longer needed.
export const fetchProtectedFileUrl = async (
  api: AxiosInstance,
  projectId: string,
  filename: string,
): Promise<string> => {
  return URL.createObjectURL(
    await downloadProjectFile(api, projectId, filename),
  );
};

export const getProjectFileUrl = (
  api: AxiosInstance,
  projectId: string,
  filename: string,
): string => {
  return api.getUri({
    url: `/api/files/v1/${encodeURIComponent(projectId)}/${encodeURIComponent(filename)}`,
  });
};
