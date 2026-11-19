// Shared backend wire contracts. Dates are JSON strings.
export interface Page<T> {
  content: T[];
  pageable: {
    sort: {
      sorted: boolean;
      unsorted: boolean;
      empty: boolean;
    };
    offset: number;
    pageNumber: number;
    pageSize: number;
    paged: boolean;
    unpaged: boolean;
  };
  totalPages: number;
  totalElements: number;
  last: boolean;
  size: number;
  number: number;
  sort: {
    sorted: boolean;
    unsorted: boolean;
    empty: boolean;
  };
  numberOfElements: number;
  first: boolean;
  empty: boolean;
}
export interface PlatformStats {
  id: number;
  projectCount: number;
  userCount: number;
  fileCount: number;
  spaceOnDisk: number;
  maxSpaceOnDisk: number;
  lastUpdate: string;
}
export interface TelemetryData {
  id: number;
  userId: string;
  sessionId: string;
  status: TelemetryStatus;
  sessionStart: string;
  groupSelections: Record<string, number> | null;
  comboSelections: Record<string, number> | null;
  formSubmissions: number;
  finalSelection: string[] | null;
  abandonedSelections: string[] | null;
  activeTags: string[] | null;
  abandonedTags: string[] | null;
  activeConstraints: string[] | null;
  abandonedConstraints: string[] | null;
  problemSpace: Record<string, string> | null;
  formResets: number;
  elapsedTime: number;
}
export interface UserCreationRequest {
  email: string;
  role: "USER" | "EDITOR" | "ADMIN";
  projectIds: string[];
}
export interface CompleteRegistrationRequest {
  name: string;
  lastName: string;
  username: string;
  password: string;
}
export interface InvitationResponse {
  email: string;
  registrationLink: string;
  status: "PENDING" | "ACCEPTED" | "EXPIRED" | "REVOKED";
}
export interface UserResponse {
  id: string;
  username: string;
  name: string;
  lastName: string;
  email: string;
  role: "USER" | "EDITOR" | "ADMIN";
}
export interface UpdateUserRequest {
  username: string;
  name: string;
  lastName: string;
  email: string;
  userType: "USER" | "EDITOR" | "ADMIN";
}
export interface UpdateProjectRequest {
  name: string;
  description?: string;
  userIds?: string[];
}
export interface PasswordRecoveryRequest {
  email: string;
}
export interface PasswordResetRequest {
  token: string;
  password: string;
}
export interface PasswordRecoveryResponse {
  email: string;
  token: string;
  resetLink: string | null;
  expiryDate: string;
  status: "PENDING" | "USED" | "EXPIRED" | "REVOKED";
}
export interface FileResponse {
  uniqueId: string;
  fileName: string;
  fileType: "IMAGE" | "IFC" | "OTHER";
  fileSize: number;
  downloadUrl: string;
  createdAt: string;
}
export interface TokenValidationResponse {
  valid: boolean;
  recovery: PasswordRecoveryResponse | null;
}
export interface CreateProjectRequest {
  name: string;
  description: string;
  userIds: string[];
}
export interface ProjectResponse {
  id: string;
  name: string;
  description: string;
  userIds: string[];
  baseCost?: number | null;
  baseValue?: number | null;
  baseArea?: number | null;
  baseResidents?: number | null;
  baseIfcFileId?: string | null;
  createdAt: string;
  updatedAt: string;
}
export interface SetupStatusResponse {
  initialized: boolean;
  secretRequired: boolean;
}
export interface SetupUserRequest {
  name: string;
  lastName?: string;
  username: string;
  email: string;
  password: string;
}
export interface FieldErrorDetail {
  field: string;
  message: string;
}
export interface ApiErrorResponse {
  status: string;
  code: string;
  message: string;
  fieldErrors?: FieldErrorDetail[];
}
export interface Combo {
  id: string;
  label: string;
  associated: string;
  compat: string[];
}
export interface Group {
  id: string;
  label: string;
  combos: Combo[];
  tags?: string[];
}
export interface KbrsConstraints {
  requiresSpaceFront?: boolean;
  requiresSpaceSide?: boolean;
  requiresSpaceBack?: boolean;
  requiresVehicle?: boolean;
  minResidentsCount?: number;
}
export interface Selection {
  id: string;
  label: string;
  description: string;
  relatedCombos: string[];
  relatedGroups: string[];
  tags?: string[];
  cost?: number;
  area?: number;
  constraints?: KbrsConstraints;
  hasImage?: boolean;
  hasIfc?: boolean;
}
export interface CustomizationSchema {
  id: string | null;
  label: string;
  groups: Group[];
  selections: Selection[];
  projectId?: string;
}
export interface LoginUserRequest {
  email: string;
  password: string;
}
export interface UserInfo {
  id: string;
  username: string;
  email: string;
  name: string;
  lastname: string;
}
export interface LoginResponse {
  accessToken: string;
  user: UserInfo;
}
export type RefreshResponse = LoginResponse;
export interface AuthState {
  accessToken: string | null;
  user: UserInfo | null;
}
export type TagCategory = "CONSTRAINT" | "AESTHETIC" | "FUNCTIONAL";
export type TagScope = "GLOBAL" | "PROJECT_SPECIFIC";
export interface TagResponse {
  id: string;
  name: string;
  category: TagCategory;
  scope: TagScope;
  projectId: string | null;
}
export interface CreateTagRequest {
  name: string;
  category: TagCategory;
  scope: TagScope;
  projectId?: string;
}
export type TelemetryStatus = "PROFILE_STARTED" | "CUSTOMIZING" | "VALIDATED";
export interface CreateTelemetryRequest {
  userId: string;
  sessionId: string;
  status: TelemetryStatus;
  sessionStart: string;
  groupSelections: Record<string, number>;
  comboSelections: Record<string, number>;
  formSubmissions: number;
  finalSelection: string[];
  abandonedSelections: string[];
  activeTags: string[];
  abandonedTags: string[];
  activeConstraints: string[];
  abandonedConstraints: string[];
  problemSpace: Record<string, string>;
  formResets: number;
  elapsedTime: number;
}
export interface ProjectBaseModelRequest {
  baseCost?: number | null;
  baseValue?: number | null;
  baseArea?: number | null;
  baseResidents?: number | null;
  baseIfcFileId?: string | null;
}
