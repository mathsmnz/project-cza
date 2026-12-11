import type { AxiosInstance } from "axios";

export interface RecommendationRequest {
  maxTotalCost?: number | null;
  maxDeltaCost?: number | null;
  maxTotalArea?: number | null;
  residentsCount?: number | null;
  hasVehicle?: boolean | null;
  spaceFront?: boolean | null;
  spaceSide?: boolean | null;
  spaceBack?: boolean | null;
  preferredAestheticTagIds?: string[];
  preferredFunctionalTagIds?: string[];
  acceptedInterventionTagIds?: string[];
}

export interface RecommendationConfigRequest {
  aestheticWeight: number;
  functionalWeight: number;
  interventionPenalty: number;
  interventionAcceptanceBonus: number;
}

export interface RecommendationConfigResponse extends RecommendationConfigRequest {
  projectId: string;
  rankingVersion: string;
}

export interface BlockingReason {
  type: "MANDATORY" | "ADJUSTABLE";
  code: string;
  message: string;
}

export interface ScoreBreakdown {
  aestheticJaccard: number;
  functionalJaccard: number;
  semanticScore: number;
  interventionPenalty: number;
  interventionAcceptanceBonus: number;
  finalScore: number;
  matchedAestheticTags: string[];
  matchedFunctionalTags: string[];
  unwantedInterventionTags: string[];
  acceptedInterventionTags: string[];
}

export interface RankedSelection {
  selectionId: string;
  label: string;
  description: string;
  relatedGroups: string[];
  relatedCombos: string[];
  tags: string[];
  totalCost: number;
  deltaCost: number;
  totalArea: number;
  hasImage: boolean;
  hasIfc: boolean;
  rank: number;
  score: ScoreBreakdown;
  explanation: string;
}

export interface IneligibleSelection {
  selectionId: string;
  label: string;
  relatedGroups: string[];
  relatedCombos: string[];
  totalCost: number;
  deltaCost: number;
  totalArea: number;
  blockingReasons: BlockingReason[];
}

export interface RecommendationResponse {
  projectId: string;
  rankingVersion: string;
  appliedConfig: RecommendationConfigResponse;
  totalEvaluated: number;
  eligibleCount: number;
  ineligibleCount: number;
  noSolution: boolean;
  recoveryHints: string[];
  recommended: RankedSelection[];
  rankedEligible: RankedSelection[];
  ineligible: IneligibleSelection[];
}

export const evaluateProjectRecommendations = async (
  api: AxiosInstance,
  projectId: string,
  request: RecommendationRequest,
): Promise<RecommendationResponse> => {
  const response = await api.post<RecommendationResponse>(
    `/api/projects/v1/${encodeURIComponent(projectId)}/recommendations`,
    request,
  );
  return response.data;
};

export const fetchRecommendationConfig = async (
  api: AxiosInstance,
  projectId: string,
): Promise<RecommendationConfigResponse> => {
  const response = await api.get<RecommendationConfigResponse>(
    `/api/projects/v1/${encodeURIComponent(projectId)}/recommendation-config`,
  );
  return response.data;
};

export const updateRecommendationConfig = async (
  api: AxiosInstance,
  projectId: string,
  request: RecommendationConfigRequest,
): Promise<RecommendationConfigResponse> => {
  const response = await api.put<RecommendationConfigResponse>(
    `/api/projects/v1/${encodeURIComponent(projectId)}/recommendation-config`,
    request,
  );
  return response.data;
};
