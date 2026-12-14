import { DEMO_MODE } from '@cza/api/demo-mode'
import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  fetchCustomerDesigns,
  createCustomerDesign,
  updateCustomerDesign,
} from '@/api/axios'
import type { CustomerDesign } from '@cza/api/designs'

export interface LocalDesignSnapshot {
  onlineDesignId: string | null
  projectId: string
  name: string
  status: string
  version: number
  selectionId: string | null
  selectedGroups: string[]
  selectedCombos: string[]
  profileData: Record<string, unknown>
  totalCost: number | null
  totalArea: number | null
  updatedAt: string
}

const LOCAL_KEY_PREFIX = (DEMO_MODE ? 'demo_' : '') + 'cza_saved_design_local_'

export const useSavedDesignStore = defineStore('savedDesign', () => {
  const localSnapshot = ref<LocalDesignSnapshot | null>(null)
  const onlineDesigns = ref<CustomerDesign[]>([])
  const syncStatus = ref<'LOCAL_ONLY' | 'SYNCED' | 'DIRTY' | 'CONFLICT'>('LOCAL_ONLY')
  const isSaving = ref(false)
  const lastSavedAt = ref<string | null>(null)
  const conflictOnlineDesign = ref<CustomerDesign | null>(null)
  const errorMessage = ref<string | null>(null)
  let snapshotTimer: number | null = null

  const demoIds = new Set<string>()
  const storageKey = (projectId: string) => `${LOCAL_KEY_PREFIX}${projectId}`

  const loadLocal = (projectId: string): LocalDesignSnapshot | null => {
    if (typeof localStorage === 'undefined') return null
    try {
      const raw = localStorage.getItem(storageKey(projectId))
      if (!raw) return null
      const parsed = JSON.parse(raw) as LocalDesignSnapshot
      // The simulated server starts empty on each full reload.
      if (DEMO_MODE && parsed.onlineDesignId && !demoIds.has(parsed.onlineDesignId)) {
        parsed.onlineDesignId = null
        parsed.version = 0
      }
      localSnapshot.value = parsed
      lastSavedAt.value = parsed.updatedAt
      syncStatus.value = parsed.onlineDesignId ? 'DIRTY' : 'LOCAL_ONLY'
      return parsed
    } catch {
      return null
    }
  }

  const saveLocal = (snapshot: Omit<LocalDesignSnapshot, 'updatedAt'>): LocalDesignSnapshot => {
    const full: LocalDesignSnapshot = {
      ...snapshot,
      updatedAt: new Date().toISOString(),
    }
    localSnapshot.value = full
    lastSavedAt.value = full.updatedAt
    if (syncStatus.value !== 'CONFLICT') {
      syncStatus.value = full.onlineDesignId ? 'DIRTY' : 'LOCAL_ONLY'
    }
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(storageKey(full.projectId), JSON.stringify(full))
      } catch {
        // ignore quota error
      }
    }
    return full
  }

  const loadOnlineDesigns = async (projectId: string): Promise<CustomerDesign[]> => {
    try {
      const list = await fetchCustomerDesigns(projectId)
      onlineDesigns.value = list
      return list
    } catch {
      return []
    }
  }

  const syncOnline = async (
    projectId: string,
    snapshotInput: Omit<LocalDesignSnapshot, 'updatedAt'>,
    forceOverwrite = false,
  ): Promise<{ ok: boolean; conflict?: boolean }> => {
    const local = saveLocal(snapshotInput)
    isSaving.value = true
    errorMessage.value = null
    try {
      let saved: CustomerDesign
      if (local.onlineDesignId) {
        saved = await updateCustomerDesign(projectId, local.onlineDesignId, {
          name: local.name,
          status: local.status,
          expectedVersion: local.version,
          forceOverwrite,
          selectionId: local.selectionId,
          selectedGroups: local.selectedGroups,
          selectedCombos: local.selectedCombos,
          profileData: local.profileData,
          totalCost: local.totalCost,
          totalArea: local.totalArea,
        })
      } else {
        saved = await createCustomerDesign(projectId, {
          name: local.name,
          status: local.status,
          selectionId: local.selectionId,
          selectedGroups: local.selectedGroups,
          selectedCombos: local.selectedCombos,
          profileData: local.profileData,
          totalCost: local.totalCost,
          totalArea: local.totalArea,
        })
      }

      if (DEMO_MODE) demoIds.add(saved.id)
      saveLocal({
        onlineDesignId: saved.id,
        projectId: saved.projectId,
        name: saved.name,
        status: saved.status,
        version: saved.version,
        selectionId: saved.selectionId,
        selectedGroups: saved.selectedGroups,
        selectedCombos: saved.selectedCombos,
        profileData: saved.profileData,
        totalCost: saved.totalCost,
        totalArea: saved.totalArea,
      })
      syncStatus.value = 'SYNCED'
      conflictOnlineDesign.value = null
      return { ok: true }
    } catch (err: unknown) {
      const resp = (err as { response?: { status?: number; data?: { code?: string; onlineDesign?: CustomerDesign } } })?.response
      if (resp?.status === 409 && resp.data?.code === 'DESIGN_VERSION_CONFLICT' && resp.data.onlineDesign) {
        conflictOnlineDesign.value = resp.data.onlineDesign
        syncStatus.value = 'CONFLICT'
        return { ok: false, conflict: true }
      }
      errorMessage.value = 'Não foi possível sincronizar online. Sua cópia local está segura.'
      return { ok: false }
    } finally {
      isSaving.value = false
    }
  }

  const resolveKeepLocalForce = async (projectId: string) => {
    if (!localSnapshot.value) return { ok: false }
    return syncOnline(projectId, localSnapshot.value, true)
  }

  const resolveUseOnline = (): CustomerDesign | null => {
    const online = conflictOnlineDesign.value
    if (!online) return null
    saveLocal({
      onlineDesignId: online.id,
      projectId: online.projectId,
      name: online.name,
      status: online.status,
      version: online.version,
      selectionId: online.selectionId,
      selectedGroups: online.selectedGroups,
      selectedCombos: online.selectedCombos,
      profileData: online.profileData,
      totalCost: online.totalCost,
      totalArea: online.totalArea,
    })
    syncStatus.value = 'SYNCED'
    conflictOnlineDesign.value = null
    return online
  }

  const resolveSaveAsCopy = async (projectId: string, copyName: string) => {
    if (!localSnapshot.value) return { ok: false }
    return syncOnline(
      projectId,
      {
        ...localSnapshot.value,
        onlineDesignId: null,
        version: 0,
        name: copyName,
      },
      false,
    )
  }

  const startPeriodicSnapshot = (getSnapshot: () => Omit<LocalDesignSnapshot, 'updatedAt'> | null, intervalMs = 60000) => {
    stopPeriodicSnapshot()
    snapshotTimer = window.setInterval(() => {
      const snap = getSnapshot()
      if (snap) {
        saveLocal(snap)
      }
    }, intervalMs)
  }

  const stopPeriodicSnapshot = () => {
    if (snapshotTimer !== null) {
      window.clearInterval(snapshotTimer)
      snapshotTimer = null
    }
  }

  return {
    localSnapshot,
    onlineDesigns,
    syncStatus,
    isSaving,
    lastSavedAt,
    conflictOnlineDesign,
    errorMessage,
    loadLocal,
    saveLocal,
    loadOnlineDesigns,
    syncOnline,
    resolveKeepLocalForce,
    resolveUseOnline,
    resolveSaveAsCopy,
    startPeriodicSnapshot,
    stopPeriodicSnapshot,
  }
})
