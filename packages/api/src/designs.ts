import type { AxiosInstance } from "axios";

export interface CustomerDesign {
  id: string;
  projectId: string;
  userId: string;
  name: string;
  status: string;
  version: number;
  selectionId: string | null;
  selectedGroups: string[];
  selectedCombos: string[];
  profileData: Record<string, unknown>;
  totalCost: number | null;
  totalArea: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateCustomerDesignRequest {
  name: string;
  status?: string;
  selectionId?: string | null;
  selectedGroups: string[];
  selectedCombos: string[];
  profileData?: Record<string, unknown>;
  totalCost?: number | null;
  totalArea?: number | null;
}

export interface UpdateCustomerDesignRequest extends CreateCustomerDesignRequest {
  expectedVersion?: number | null;
  forceOverwrite?: boolean;
}

export const fetchCustomerDesigns = async (
  api: AxiosInstance,
  projectId: string,
): Promise<CustomerDesign[]> => {
  const response = await api.get<CustomerDesign[]>(
    `/api/projects/v1/${encodeURIComponent(projectId)}/designs`,
  );
  return response.data;
};

export const createCustomerDesign = async (
  api: AxiosInstance,
  projectId: string,
  request: CreateCustomerDesignRequest,
): Promise<CustomerDesign> => {
  const response = await api.post<CustomerDesign>(
    `/api/projects/v1/${encodeURIComponent(projectId)}/designs`,
    request,
  );
  return response.data;
};

export const updateCustomerDesign = async (
  api: AxiosInstance,
  projectId: string,
  designId: string,
  request: UpdateCustomerDesignRequest,
): Promise<CustomerDesign> => {
  const response = await api.put<CustomerDesign>(
    `/api/projects/v1/${encodeURIComponent(projectId)}/designs/${encodeURIComponent(designId)}`,
    request,
  );
  return response.data;
};

export const deleteCustomerDesign = async (
  api: AxiosInstance,
  projectId: string,
  designId: string,
): Promise<void> => {
  await api.delete(
    `/api/projects/v1/${encodeURIComponent(projectId)}/designs/${encodeURIComponent(designId)}`,
  );
};
