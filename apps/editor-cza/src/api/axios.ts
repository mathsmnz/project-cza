import { createApiClient } from '@cza/api/client'
import { useAuthStore } from '@/stores/auth'
import {
  apiLogin as apiLoginRequest,
  apiLogout as apiLogoutRequest,
  apiRefresh as apiRefreshRequest,
} from '@cza/api/auth'
import {
  fetchProjects as fetchProjectsRequest,
  fetchUserProjects as fetchUserProjectsRequest,
  updateProjectBaseModel as updateProjectBaseModelRequest,
} from '@cza/api/projects'
import {
  setProjectSelections as setProjectSelectionsRequest,
  fetchProjectSelections as fetchProjectSelectionsRequest,
} from '@cza/api/selections'
import {
  uploadProjectFile as uploadProjectFileRequest,
  downloadProjectFile as downloadProjectFileRequest,
  listSpaceArchives as listSpaceArchivesRequest,
  fetchProtectedFileUrl as fetchProtectedFileUrlRequest,
} from '@cza/api/files'
import {
  fetchAllTagsForProject as fetchAllTagsForProjectRequest,
  createTag as createTagRequest,
  deleteTag as deleteTagRequest,
} from '@cza/api/tags'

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
export const updateProjectBaseModel = updateProjectBaseModelRequest.bind(null, api)
export const setProjectSelections = setProjectSelectionsRequest.bind(null, api)
export const fetchProjectSelections = fetchProjectSelectionsRequest.bind(null, api)
export const uploadProjectFile = uploadProjectFileRequest.bind(null, api)
export const downloadProjectFile = downloadProjectFileRequest.bind(null, api)
export const listSpaceArchives = listSpaceArchivesRequest.bind(null, api)
export const fetchProtectedFileUrl = fetchProtectedFileUrlRequest.bind(null, api)
export const fetchAllTagsForProject = fetchAllTagsForProjectRequest.bind(null, api)
export const createTag = createTagRequest.bind(null, api)
export const deleteTag = deleteTagRequest.bind(null, api)

export default api
