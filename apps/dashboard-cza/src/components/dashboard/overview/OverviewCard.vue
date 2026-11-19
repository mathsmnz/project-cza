<script setup lang="ts">
import { UiButton, UiFeedback } from '@cza/ui'

import { nextTick, onMounted, onUnmounted, ref, watch, computed } from 'vue'
import { Chart, registerables } from 'chart.js'
import { fetchPlatformStats, forceRefreshPlatformStats } from '@/api/axios.ts'
import type { PlatformStats } from '@cza/api/types'
import { formatBytes } from '@/util/util.ts'
import { useToastStore } from '@/stores/toast.ts'

Chart.register(...registerables)

// --- STATE MANAGEMENT ---
const stats = ref<PlatformStats | null>(null)
const isLoading = ref(true)
const error = ref<string | null>(null)
const diskChartRef = ref<HTMLCanvasElement | null>(null)
let diskChartInstance: Chart | null = null

const toastStore = useToastStore()

// --- COMPUTED PROPERTIES ---
const diskUsagePercentage = computed(() => {
  if (!stats.value) return 0
  return Math.round((stats.value.spaceOnDisk / stats.value.maxSpaceOnDisk) * 100)
})

const diskUsageColor = computed(() => {
  const percentage = diskUsagePercentage.value
  if (percentage >= 90) return 'text-red-600'
  return 'text-black'
})

const diskUsageBarColor = computed(() => {
  const percentage = diskUsagePercentage.value
  if (percentage >= 90) return 'bg-red-600'
  return 'bg-black'
})

// --- CHART LOGIC ---
function createOrUpdateDiskUsageChart() {
  if (!diskChartRef.value || !stats.value) return

  const usedSpace = stats.value.spaceOnDisk
  const freeSpace = stats.value.maxSpaceOnDisk - usedSpace

  const percentage = diskUsagePercentage.value
  let usedColor = '#000000' // black
  if (percentage >= 90) usedColor = '#DC2626' // red

  const data = {
    labels: ['Used Space', 'Free Space'],
    datasets: [
      {
        data: [usedSpace, freeSpace],
        backgroundColor: [usedColor, '#E5E7EB'],
        borderColor: '#FFFFFF',
        borderWidth: 3,
        hoverOffset: 8,
      },
    ],
  }

  if (diskChartInstance) {
    diskChartInstance.data = data
    diskChartInstance.update()
  } else {
    const ctx = diskChartRef.value.getContext('2d') as CanvasRenderingContext2D
    diskChartInstance = new Chart(ctx, {
      type: 'doughnut',
      data,
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '75%',
        plugins: {
          legend: {
            display: false,
          },
          tooltip: {
            backgroundColor: '#1F2937',
            padding: 12,
            titleFont: { size: 14, weight: 600 },
            bodyFont: { size: 13 },
            callbacks: {
              label: function (context) {
                const label = context.label || ''
                const value = context.raw as number
                return `${label}: ${formatBytes(value)}`
              },
            },
          },
        },
      },
    })
  }
}

// --- LIFECYCLE HOOKS ---
const loadStats = async (forceRefresh = false, showLoading = true) => {
  try {
    if (showLoading) isLoading.value = true
    stats.value = forceRefresh ? await forceRefreshPlatformStats() : await fetchPlatformStats()
    error.value = null
  } catch (err) {
    console.error('Failed to fetch platform stats', err)
    if (showLoading) error.value = 'Failed to load statistics'
    toastStore.addToast('Falha ao carregar estatísticas.', 'error')
  } finally {
    if (showLoading) isLoading.value = false
  }
}

onMounted(() => {
  // Update on demand when opening the page
  loadStats(true, true)
})

watch(
  stats,
  async () => {
    if (stats.value) {
      await nextTick()
      createOrUpdateDiskUsageChart()
    }
  },
  { deep: true },
)
</script>

<template>
  <div class="min-fit">
    <!-- Loading State -->
    <div v-if="isLoading" role="status" aria-label="Carregando estatísticas" class="grid grid-cols-1 md:grid-cols-3 gap-6">
      <div v-for="i in 3" :key="i" class="cza-card p-6 animate-pulse">
        <div class="h-4 bg-gray-50 w-24 mb-4"></div>
        <div class="h-8 bg-gray-50 w-16"></div>
      </div>
      <div class="cza-card p-6 animate-pulse col-span-1 md:col-span-3">
        <div class="h-6 bg-gray-50 w-32 mb-4"></div>
        <div class="h-48 bg-gray-50"></div>
      </div>
    </div>

    <!-- Error State -->
    <UiFeedback v-else-if="error" mode="error" :title="error"><UiButton class="mt-4" @click="loadStats(true, true)">Tentar novamente</UiButton></UiFeedback>

    <!-- Stats Display -->
    <div v-else-if="stats" class="grid grid-cols-1 md:grid-cols-3 gap-6">
      <!-- Projects Card -->
      <div class="cza-card p-6 transition-all duration-200">
        <div class="flex items-center justify-between mb-2">
          <h3 class="text-sm font-semibold text-black tracking-wide">Projects</h3>
          <div class="p-2 bg-black text-white border border-gray-300">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"
              />
            </svg>
          </div>
        </div>
        <p class="text-4xl font-semibold text-black mt-4">
          {{ stats.projectCount.toLocaleString() }}
        </p>
        <p class="text-xs text-gray-500 font-semibold tracking-wide mt-2">Total active projects</p>
      </div>

      <!-- Users Card -->
      <div class="cza-card p-6 transition-all duration-200">
        <div class="flex items-center justify-between mb-2">
          <h3 class="text-sm font-semibold text-black tracking-wide">Users</h3>
          <div class="p-2 bg-white text-black border border-gray-300">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
              />
            </svg>
          </div>
        </div>
        <p class="text-4xl font-semibold text-black mt-4">{{ stats.userCount.toLocaleString() }}</p>
        <p class="text-xs text-gray-500 font-semibold tracking-wide mt-2">Registered accounts</p>
      </div>

      <!-- Files Card -->
      <div class="cza-card p-6 transition-all duration-200">
        <div class="flex items-center justify-between mb-2">
          <h3 class="text-sm font-semibold text-black tracking-wide">Files</h3>
          <div class="p-2 bg-black text-white border border-gray-300">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"
              />
            </svg>
          </div>
        </div>
        <p class="text-4xl font-semibold text-black mt-4">{{ stats.fileCount.toLocaleString() }}</p>
        <p class="text-xs text-gray-500 font-semibold tracking-wide mt-2">Uploaded files</p>
      </div>

      <!-- Disk Usage Card -->
      <div class="cza-card p-6 col-span-1 md:col-span-3">
        <div
          class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-gray-200"
        >
          <div class="flex items-center gap-4">
            <h3 class="text-xl font-semibold text-black tracking-wide">Storage Overview</h3>
            <UiButton
              variant="primary"
              @click="loadStats(true, true)"
              class="flex-shrink-0"
              title="Refresh stats"
            >
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                />
              </svg>
            </UiButton>
          </div>
          <span
            class="w-max px-4 py-1.5 border border-gray-300 text-sm font-semibold uppercase tracking-wide"
            :class="[diskUsagePercentage >= 90 ? 'bg-red-600 text-white' : 'bg-black text-white']"
          >
            {{ diskUsagePercentage }}% Used
          </span>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-3 gap-8 items-center">
          <!-- Chart Section -->
          <div class="lg:col-span-1 flex flex-col items-center">
            <div class="relative h-56 w-56 border border-gray-300 p-4 bg-white">
              <canvas ref="diskChartRef"></canvas>
              <div
                class="absolute inset-0 flex flex-col items-center justify-center pointer-events-none"
              >
                <span class="text-4xl font-semibold" :class="diskUsageColor">
                  {{ diskUsagePercentage }}%
                </span>
                <span class="text-sm text-gray-600 font-semibold tracking-wide mt-1">USED</span>
              </div>
            </div>
          </div>

          <!-- Stats Section -->
          <div class="lg:col-span-2 space-y-4">
            <!-- Used Space -->
            <div class="cza-card p-4 transition-shadow">
              <div class="flex justify-between items-baseline mb-3">
                <span class="text-sm font-semibold text-black tracking-wide">Used Space</span>
                <span class="text-xl font-semibold" :class="diskUsageColor">
                  {{ formatBytes(stats.spaceOnDisk) }}
                </span>
              </div>
              <div class="w-full cza-card h-4 overflow-hidden">
                <div
                  :class="diskUsageBarColor"
                  class="h-full transition-all duration-500"
                  :style="{ width: diskUsagePercentage + '%' }"
                ></div>
              </div>
            </div>

            <!-- Free Space -->
            <div class="cza-card p-4 transition-shadow">
              <div class="flex justify-between items-baseline mb-2">
                <span class="text-sm font-semibold text-black tracking-wide">Free Space</span>
                <span class="text-xl font-semibold text-black">
                  {{ formatBytes(stats.maxSpaceOnDisk - stats.spaceOnDisk) }}
                </span>
              </div>
              <div class="text-xs text-gray-500 font-semibold uppercase tracking-wide mt-2">
                Available for new uploads
              </div>
            </div>

            <!-- Total Capacity -->
            <div class="cza-card p-4 transition-shadow">
              <div class="flex justify-between items-baseline">
                <span class="text-sm font-semibold text-black tracking-wide">Total Capacity</span>
                <span class="text-xl font-semibold text-black">
                  {{ formatBytes(stats.maxSpaceOnDisk) }}
                </span>
              </div>
            </div>
          </div>
        </div>

        <!-- Warning Alert -->
        <div v-if="diskUsagePercentage >= 90" class="mt-6 bg-white border-2 border-red-600 p-4">
          <div class="flex items-start">
            <svg
              class="w-6 h-6 text-red-600 mt-0.5 mr-3 flex-shrink-0"
              fill="currentColor"
              viewBox="0 0 20 20"
            >
              <path
                fill-rule="evenodd"
                d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
                clip-rule="evenodd"
              />
            </svg>
            <div>
              <h4 class="text-sm font-semibold text-red-600 tracking-wide">Storage Almost Full</h4>
              <p class="text-sm text-black font-semibold mt-1">
                Your storage is critically low. Please consider upgrading or removing unused files.
              </p>
            </div>
          </div>
        </div>
        <div v-else-if="diskUsagePercentage >= 75" class="mt-6 cza-card p-4">
          <div class="flex items-start">
            <svg
              class="w-6 h-6 text-black mt-0.5 mr-3 flex-shrink-0"
              fill="currentColor"
              viewBox="0 0 20 20"
            >
              <path
                fill-rule="evenodd"
                d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
                clip-rule="evenodd"
              />
            </svg>
            <div>
              <h4 class="text-sm font-semibold text-black tracking-wide">Storage Running Low</h4>
              <p class="text-sm text-gray-700 font-semibold mt-1">
                You're using over 75% of your storage. Consider cleaning up old files.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
@keyframes pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.5;
  }
}

.animate-pulse {
  animation: pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
}
</style>
