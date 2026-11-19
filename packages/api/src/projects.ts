import type { AxiosInstance } from "axios";
import type {
  Page,
  UpdateProjectRequest,
  CreateProjectRequest,
  ProjectResponse,
  ProjectBaseModelRequest,
} from "./types";

export const fetchProjects = async (
  api: AxiosInstance,
  page = 0,
  size = 10,
  sort = "name,asc",
): Promise<Page<ProjectResponse>> => {
  try {
    const response = await api.get<Page<ProjectResponse>>("/api/projects/v1/", {
      params: { page, size, sort },
    });
    return response.data;
  } catch (error) {
    console.error("Failed to fetch projects:", error);
    throw error;
  }
};

export const createProject = async (
  api: AxiosInstance,
  projectData: CreateProjectRequest,
): Promise<ProjectResponse> => {
  try {
    const response = await api.post<ProjectResponse>(
      "/api/projects/v1/",
      projectData,
    );
    return response.data;
  } catch (error) {
    console.error("Failed to create new project:", error);
    throw error;
  }
};

export const updateProject = async (
  api: AxiosInstance,
  projectId: string,
  projectData: UpdateProjectRequest,
): Promise<ProjectResponse> => {
  try {
    const response = await api.put<ProjectResponse>(
      `/api/projects/v1/${encodeURIComponent(projectId)}`,
      projectData,
    );
    return response.data;
  } catch (error) {
    console.error(
      `Failed to update project with ID "${encodeURIComponent(projectId)}":`,
      error,
    );
    throw error;
  }
};

export const saveProject = async (
  api: AxiosInstance,
  project: ProjectResponse,
): Promise<ProjectResponse> => {
  const request = {
    name: project.name,
    description: project.description,
    userIds: project.userIds,
  };
  return project.id
    ? updateProject(api, project.id, request)
    : createProject(api, request);
};

export const deleteProject = async (
  api: AxiosInstance,
  projectId: string,
  confirmationCode: string,
): Promise<void> => {
  await api.post(
    `/api/projects/v1/${encodeURIComponent(projectId)}/delete`,
    confirmationCode,
    {
      headers: { "Content-Type": "text/plain" },
    },
  );
};

export const fetchUserProjects = async (
  api: AxiosInstance,
  userId: string,
): Promise<ProjectResponse[]> => {
  try {
    const response = await api.get<ProjectResponse[]>(
      `/api/users/v1/${encodeURIComponent(userId)}/projects`,
    );
    return response.data;
  } catch (err) {
    console.error(
      `Failed to fetch projects for user ${encodeURIComponent(userId)}:`,
      err,
    );
    throw err;
  }
};

export const updateProjectBaseModel = async (
  api: AxiosInstance,
  projectId: string,
  payload: ProjectBaseModelRequest,
): Promise<ProjectResponse> => {
  try {
    const response = await api.put<ProjectResponse>(
      `/api/projects/v1/${encodeURIComponent(projectId)}/base-model`,
      payload,
    );
    return response.data;
  } catch (err) {
    console.error(
      `Failed to update base model for project ${encodeURIComponent(projectId)}:`,
      err,
    );
    throw err;
  }
};
