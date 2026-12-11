import { createApiClient } from '@cza/api/client'
import { useAuthStore } from '@/stores/auth'
import {
  fetchUserInfo as fetchUserInfoRequest,
  updateUser as updateUserRequest,
  deleteUser as deleteUserRequest,
  fetchConfirmationKey as fetchConfirmationKeyRequest,
} from '@cza/api/users'
import {
  inviteUser as inviteUserRequest,
  getInvitationByToken as getInvitationByTokenRequest,
  completeRegistration as completeRegistrationRequest,
  revokeInvitation as revokeInvitationRequest,
  deleteInvitation as deleteInvitationRequest,
  refreshInvitation as refreshInvitationRequest,
  fetchInvitations as fetchInvitationsRequest,
} from '@cza/api/invitations'
import {
  requestPasswordRecovery as requestPasswordRecoveryRequest,
  fetchRecoveryToken as fetchRecoveryTokenRequest,
  resetPassword as resetPasswordRequest,
  fetchAllPasswordRecoveries as fetchAllPasswordRecoveriesRequest,
  refreshRecoveryToken as refreshRecoveryTokenRequest,
  revokeRecoveryRequest as revokeRecoveryRequestRequest,
  deleteRecoveryRequest as deleteRecoveryRequestRequest,
} from '@cza/api/recovery'
import {
  fetchProjects as fetchProjectsRequest,
  createProject as createProjectRequest,
  saveProject as saveProjectRequest,
  deleteProject as deleteProjectRequest,
} from '@cza/api/projects'
import {
  fetchPlatformStats as fetchPlatformStatsRequest,
  forceRefreshPlatformStats as forceRefreshPlatformStatsRequest,
} from '@cza/api/stats'
import { getAllTelemetry as getAllTelemetryRequest } from '@cza/api/telemetry'
import {
  getSetupStatus as getSetupStatusRequest,
  executeSetup as executeSetupRequest,
} from '@cza/api/setup'
import {
  createArmRun as createArmRunRequest,
  listArmRuns as listArmRunsRequest,
  getArmRun as getArmRunRequest,
} from '@cza/api/arm'

export {
  PUBLIC_ENDPOINTS,
  isPublicEndpoint,
  SYNC_STORAGE_KEY,
  AUTH_CHANNEL_NAME,
} from '@cza/api/client'
const client = createApiClient(import.meta.env.VITE_BASE_API_PATH, () => useAuthStore())
const api = client.api
export const synchronizedTokenRefresh = client.synchronizedTokenRefresh
if (import.meta.hot) import.meta.hot.dispose(client.dispose)

export const fetchUserInfo = fetchUserInfoRequest.bind(null, api)
export const updateUser = updateUserRequest.bind(null, api)
export const deleteUser = deleteUserRequest.bind(null, api)
export const fetchConfirmationKey = fetchConfirmationKeyRequest.bind(null, api)
export const inviteUser = inviteUserRequest.bind(null, api)
export const getInvitationByToken = getInvitationByTokenRequest.bind(null, api)
export const completeRegistration = completeRegistrationRequest.bind(null, api)
export const revokeInvitation = revokeInvitationRequest.bind(null, api)
export const deleteInvitation = deleteInvitationRequest.bind(null, api)
export const refreshInvitation = refreshInvitationRequest.bind(null, api)
export const fetchInvitations = fetchInvitationsRequest.bind(null, api)
export const requestPasswordRecovery = requestPasswordRecoveryRequest.bind(null, api)
export const fetchRecoveryToken = fetchRecoveryTokenRequest.bind(null, api)
export const resetPassword = resetPasswordRequest.bind(null, api)
export const fetchAllPasswordRecoveries = fetchAllPasswordRecoveriesRequest.bind(null, api)
export const refreshRecoveryToken = refreshRecoveryTokenRequest.bind(null, api)
export const revokeRecoveryRequest = revokeRecoveryRequestRequest.bind(null, api)
export const deleteRecoveryRequest = deleteRecoveryRequestRequest.bind(null, api)
export const fetchProjects = fetchProjectsRequest.bind(null, api)
export const createProject = createProjectRequest.bind(null, api)
export const saveProject = saveProjectRequest.bind(null, api)
export const deleteProject = deleteProjectRequest.bind(null, api)
export const fetchPlatformStats = fetchPlatformStatsRequest.bind(null, api)
export const forceRefreshPlatformStats = forceRefreshPlatformStatsRequest.bind(null, api)
export const getAllTelemetry = getAllTelemetryRequest.bind(null, api)
export const getSetupStatus = getSetupStatusRequest.bind(null, api)
export const executeSetup = executeSetupRequest.bind(null, api)
export const createArmRun = createArmRunRequest.bind(null, api)
export const listArmRuns = listArmRunsRequest.bind(null, api)
export const getArmRun = getArmRunRequest.bind(null, api)

export default api
