import type { AxiosInstance } from "axios";

export interface CreateArmRunRequest {
  projectId?: string | null;
  fromDate?: string | null;
  toDate?: string | null;
  minSupport?: number;
  minConfidence?: number;
  maxRuleSize?: number;
  maxRules?: number;
  includeDemoOrTest?: boolean;
}

export interface ArmRuleDto {
  id: string;
  category: "FINAL_SELECTION" | "ABANDONED_SELECTIONS";
  antecedents: string[];
  consequents: string[];
  antecedentLabels: string[];
  consequentLabels: string[];
  supportCount: number;
  transactionDenominator: number;
  support: number;
  confidence: number;
  lift: number;
  structuralCooccurrence: boolean;
}

export interface ArmRunResponse {
  id: string;
  projectId: string | null;
  triggeredByUserId: string;
  status: string;
  algorithmVersion: string;
  contractVersion: string;
  fromDate: string | null;
  toDate: string | null;
  minSupport: number;
  minConfidence: number;
  maxRuleSize: number;
  maxRules: number;
  includeDemoOrTest: boolean;
  sourceSessionCount: number;
  validatedSessionCount: number;
  finalTransactionCount: number;
  abandonedTransactionCount: number;
  finalRules: ArmRuleDto[];
  abandonedRules: ArmRuleDto[];
  errorMessage: string | null;
  createdAt: string;
  completedAt: string | null;
}

export const createArmRun = async (
  api: AxiosInstance,
  request: CreateArmRunRequest,
): Promise<ArmRunResponse> => {
  const response = await api.post<ArmRunResponse>("/api/arm/v1/runs", request);
  return response.data;
};

export const listArmRuns = async (
  api: AxiosInstance,
  projectId?: string,
): Promise<ArmRunResponse[]> => {
  const response = await api.get<ArmRunResponse[]>("/api/arm/v1/runs", {
    params: projectId ? { projectId } : undefined,
  });
  return response.data;
};

export const getArmRun = async (
  api: AxiosInstance,
  runId: string,
): Promise<ArmRunResponse> => {
  const response = await api.get<ArmRunResponse>(
    `/api/arm/v1/runs/${encodeURIComponent(runId)}`,
  );
  return response.data;
};
