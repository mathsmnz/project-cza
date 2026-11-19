import type { AxiosInstance } from "axios";
import type { TagResponse, CreateTagRequest } from "./types";

export const fetchGlobalTags = async (
  api: AxiosInstance,
): Promise<TagResponse[]> => {
  const response = await api.get<TagResponse[]>("/api/tags/global");
  return response.data;
};

export const fetchProjectTags = async (
  api: AxiosInstance,
  projectId: string,
): Promise<TagResponse[]> => {
  const response = await api.get<TagResponse[]>(
    `/api/tags/project/${encodeURIComponent(projectId)}`,
  );
  return response.data;
};

export const fetchAllTagsForProject = async (
  api: AxiosInstance,
  projectId: string,
): Promise<TagResponse[]> => {
  const response = await api.get<TagResponse[]>(
    `/api/tags/all/${encodeURIComponent(projectId)}`,
  );
  return response.data;
};

export const createTag = async (
  api: AxiosInstance,
  request: CreateTagRequest,
): Promise<TagResponse> => {
  const response = await api.post<TagResponse>("/api/tags", request);
  return response.data;
};

export const deleteTag = async (
  api: AxiosInstance,
  tagId: string,
): Promise<void> => {
  await api.delete(`/api/tags/${encodeURIComponent(tagId)}`);
};
