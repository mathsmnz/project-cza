import type { AxiosInstance, AxiosError } from "axios";
import type { CustomizationSchema } from "./types";

export const setProjectSelections = async (
  api: AxiosInstance,
  projectId: string,
  selections: CustomizationSchema,
): Promise<CustomizationSchema> => {
  try {
    const response = await api.put<CustomizationSchema>(
      `/api/projects/v1/${encodeURIComponent(projectId)}/selections`,
      selections,
    );
    return response.data;
  } catch (err) {
    console.error(
      `Failed to set selections for project ${encodeURIComponent(projectId)}:`,
      err,
    );
    throw err;
  }
};

export const fetchProjectSelections = async (
  api: AxiosInstance,
  projectId: string,
): Promise<CustomizationSchema | null> => {
  try {
    const response = await api.get<CustomizationSchema>(
      `/api/projects/v1/${encodeURIComponent(projectId)}/selections`,
    );
    return response.data;
  } catch (error) {
    const err = error as AxiosError;

    if (err.response?.status === 404) {
      console.warn(
        `No selections found for project ${encodeURIComponent(projectId)} (404).`,
      );
      return null;
    }

    console.error(
      `Failed to fetch selections for project ${encodeURIComponent(projectId)}:`,
      err,
    );
    throw err;
  }
};
