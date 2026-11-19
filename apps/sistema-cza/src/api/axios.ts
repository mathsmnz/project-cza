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
import { createTelemetry as createTelemetryRequest } from '@cza/api/telemetry'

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

export default api
export const fetchAllTagsForProject = fetchAllTagsForProjectRequest.bind(null, api)
