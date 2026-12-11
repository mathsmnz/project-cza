import { createApiClient } from '@cza/api/client'
import { fetchAllTagsForProject as fetchAllTagsForProjectRequest } from '@cza/api/tags'
import { useAuthStore } from '@/stores/auth'
import {
  apiLogin as apiLoginRequest,
  apiLogout as apiLogoutRequest,
  apiRefresh as apiRefreshRequest,
} from '@cza/api/auth'
import {
  fetchProjects as fetchProjectsRequest,
  fetchUserProjects as fetchUserProjectsRequest,
} from '@cza/api/projects'
import { fetchProjectSelections as fetchProjectSelectionsRequest } from '@cza/api/selections'
import {
  downloadProjectFile as downloadProjectFileRequest,
  fetchProtectedFileUrl as fetchProtectedFileUrlRequest,
} from '@cza/api/files'
import {
  createTelemetry as createTelemetryRequest,
  completeTelemetry as completeTelemetryRequest,
} from '@cza/api/telemetry'
import { evaluateProjectRecommendations as evaluateProjectRecommendationsRequest } from '@cza/api/recommendations'
import {
  fetchCustomerDesigns as fetchCustomerDesignsRequest,
  createCustomerDesign as createCustomerDesignRequest,
  updateCustomerDesign as updateCustomerDesignRequest,
  deleteCustomerDesign as deleteCustomerDesignRequest,
} from '@cza/api/designs'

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

export const apiLogin = apiLoginRequest.bind(null, api)
export const apiLogout = apiLogoutRequest.bind(null, api)
export const apiRefresh = apiRefreshRequest.bind(null, api)
export const fetchProjects = fetchProjectsRequest.bind(null, api)
export const fetchUserProjects = fetchUserProjectsRequest.bind(null, api)
export const fetchProjectSelections = fetchProjectSelectionsRequest.bind(null, api)
export const downloadProjectFile = downloadProjectFileRequest.bind(null, api)
export const fetchProtectedFileUrl = fetchProtectedFileUrlRequest.bind(null, api)
export const createTelemetry = createTelemetryRequest.bind(null, api)
export const completeTelemetry = completeTelemetryRequest.bind(null, api)
export const evaluateProjectRecommendations = evaluateProjectRecommendationsRequest.bind(null, api)
export const fetchCustomerDesigns = fetchCustomerDesignsRequest.bind(null, api)
export const createCustomerDesign = createCustomerDesignRequest.bind(null, api)
export const updateCustomerDesign = updateCustomerDesignRequest.bind(null, api)
export const deleteCustomerDesign = deleteCustomerDesignRequest.bind(null, api)

export default api
export const fetchAllTagsForProject = fetchAllTagsForProjectRequest.bind(null, api)
