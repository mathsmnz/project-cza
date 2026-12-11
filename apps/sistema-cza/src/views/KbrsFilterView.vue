<script setup lang="ts">
import { UiButton, UiFeedback } from '@cza/ui'
import { computed, reactive, ref, watch } from 'vue'
import { fetchAllTagsForProject } from '@/api/axios'
import { useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useProjectsStore } from '@/stores/projects'
import { useTelemetryStore } from '@/stores/telemetry'
import { useRecommendationStore } from '@/stores/recommendation'
import type { Selection } from '@/types/types'

type ConstraintResult = {
  valid: boolean
  label: string
  detail: string
}

const router = useRouter()
const projectsStore = useProjectsStore()
const telemetryStore = useTelemetryStore()
const recommendationStore = useRecommendationStore()
const { currentProject, currentProjectCustomization } = storeToRefs(projectsStore)
const tagNames = ref<Record<string, string>>({})
watch(() => currentProject.value?.id, async (projectId, _, onCleanup) => {
  let active = true
  onCleanup(() => { active = false })
  tagNames.value = {}
  if (!projectId) return
  try {
    const tags = await fetchAllTagsForProject(projectId)
    if (active) tagNames.value = Object.fromEntries(tags.map(tag => [tag.id, tag.name]))
  } catch {
    // Missing labels must not block configuration browsing.
  }
}, { immediate: true })

const profile = reactive({
  maxDeltaCost: 45000,
  maxTotalArea: 75,
  residentsCount: 3,
  hasVehicle: false,
  spaceFront: true,
  spaceSide: true,
  spaceBack: true,
})

const baseCost = computed(() => Number(currentProject.value?.baseCost ?? 0))
const selections = computed(() => currentProjectCustomization.value?.selections ?? [])

watch(
  currentProject,
  (project) => {
    if (!project) return

    profile.maxDeltaCost = project.baseCost
      ? Math.round(Number(project.baseCost) * 0.35)
      : profile.maxDeltaCost
    profile.maxTotalArea = project.baseArea
      ? Number((Number(project.baseArea) * 1.35).toFixed(2))
      : profile.maxTotalArea
    profile.residentsCount = project.baseResidents ?? profile.residentsCount
  },
  { immediate: true },
)

const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const problemSpaceItems = computed(() => [
  `maxDeltaCost:${profile.maxDeltaCost || 'sem-limite'}`,
  `maxTotalArea:${profile.maxTotalArea || 'sem-limite'}`,
  `residentsCount:${profile.residentsCount}`,
  `hasVehicle:${profile.hasVehicle}`,
  `spaceFront:${profile.spaceFront}`,
  `spaceSide:${profile.spaceSide}`,
  `spaceBack:${profile.spaceBack}`,
])

function getSelectionIncrementalCost(selection: Selection): number {
  const registeredCost = Number(selection.cost ?? 0)

  if (!baseCost.value) {
    return registeredCost
  }

  const deltaFromBase = registeredCost - baseCost.value

  // In the project data, some selections may store the option cost directly
  // instead of the full resulting-house value. In that case, subtracting the
  // base house would incorrectly show an expansion as "economy".
  return deltaFromBase > 0 ? deltaFromBase : registeredCost
}

function getSelectionTotalArea(selection: Selection): number {
  return Number(selection.area ?? 0)
}

function evaluateSelection(selection: Selection): ConstraintResult[] {
  const constraints = selection.constraints
  const incrementalCost = getSelectionIncrementalCost(selection)
  const totalArea = getSelectionTotalArea(selection)

  return [
    {
      valid: !constraints?.requiresSpaceFront || profile.spaceFront,
      label: 'Recuo frontal',
      detail: constraints?.requiresSpaceFront
        ? 'A alternativa exige espaço frontal.'
        : 'Não exige espaço frontal.',
    },
    {
      valid: !constraints?.requiresSpaceSide || profile.spaceSide,
      label: 'Recuo lateral',
      detail: constraints?.requiresSpaceSide
        ? 'A alternativa exige espaço lateral.'
        : 'Não exige espaço lateral.',
    },
    {
      valid: !constraints?.requiresSpaceBack || profile.spaceBack,
      label: 'Fundo do terreno',
      detail: constraints?.requiresSpaceBack
        ? 'A alternativa exige espaço nos fundos.'
        : 'Não exige espaço nos fundos.',
    },
    {
      valid: !constraints?.requiresVehicle || profile.hasVehicle,
      label: 'Veículo/garagem',
      detail: constraints?.requiresVehicle
        ? 'A alternativa exige acesso a veículo.'
        : 'Não exige veículo.',
    },
    {
      valid:
        !constraints?.minResidentsCount || profile.residentsCount >= constraints.minResidentsCount,
      label: 'Moradores',
      detail: constraints?.minResidentsCount
        ? `Exige família com ${constraints.minResidentsCount}+ moradores.`
        : 'Não define mínimo de moradores.',
    },
    {
      valid: !profile.maxDeltaCost || incrementalCost <= profile.maxDeltaCost,
      label: 'Acréscimo de custo',
      detail: `Custo incremental estimado da alternativa: ${currencyFormatter.format(incrementalCost)}.`,
    },
    {
      valid: !profile.maxTotalArea || totalArea <= profile.maxTotalArea,
      label: 'Área total',
      detail: `Área total da alternativa: ${totalArea.toFixed(2)} m².`,
    },
  ]
}

const evaluatedSelections = computed(() =>
  selections.value
    .map((selection) => {
      const checks = evaluateSelection(selection)
      const failedChecks = checks.filter((check) => !check.valid)
      const incrementalCost = getSelectionIncrementalCost(selection)
      const totalArea = getSelectionTotalArea(selection)

      return {
        selection,
        checks,
        failedChecks,
        isValid: failedChecks.length === 0,
        incrementalCost,
        totalCost: Number(selection.cost ?? 0),
        totalArea,
      }
    })
    .sort(
      (a, b) =>
        Number(b.isValid) - Number(a.isValid) || a.failedChecks.length - b.failedChecks.length,
    ),
)

const validSelections = computed(() => evaluatedSelections.value.filter((item) => item.isValid))
const blockedSelections = computed(() => evaluatedSelections.value.filter((item) => !item.isValid))

function persistProblemSpaceDemo() {
  telemetryStore.setProblemSpace('kbrs_maxDeltaCost', String(profile.maxDeltaCost || ''))
  telemetryStore.setProblemSpace('kbrs_maxTotalArea', String(profile.maxTotalArea || ''))
  telemetryStore.setProblemSpace('kbrs_residentsCount', String(profile.residentsCount))
  telemetryStore.setProblemSpace('kbrs_hasVehicle', String(profile.hasVehicle))
  telemetryStore.setProblemSpace('kbrs_spaceFront', String(profile.spaceFront))
  telemetryStore.setProblemSpace('kbrs_spaceSide', String(profile.spaceSide))
  telemetryStore.setProblemSpace('kbrs_spaceBack', String(profile.spaceBack))

  recommendationStore.maxDeltaCost = profile.maxDeltaCost || null
  recommendationStore.areaLimit = profile.maxTotalArea || 0
  recommendationStore.residentsCount = profile.residentsCount
  recommendationStore.hasVehicle = profile.hasVehicle
  recommendationStore.spaceFront = profile.spaceFront
  recommendationStore.spaceSide = profile.spaceSide
  recommendationStore.spaceBack = profile.spaceBack
  recommendationStore.persistProfile?.(currentProject.value?.id)
}

function goToOptions() {
  persistProblemSpaceDemo()
  router.push('/options')
}
</script>

<template>
  <main class="h-full w-full overflow-y-auto bg-white">
    <section class="border-b-2 border-black bg-gray-50 px-6 py-6 md:px-10">
      <div
        class="max-w-7xl mx-auto flex flex-col gap-4 md:flex-row md:items-end md:justify-between"
      >
        <div>
          <p class="text-xs font-semibold uppercase tracking-[0.3em] text-gray-500">
            Demonstração KBRS
          </p>
          <h1 class="mt-2 text-2xl md:text-3xl font-semibold text-black">
            Filtragem simbólica de alternativas
          </h1>
          <p class="mt-3 max-w-3xl text-gray-600">
            Esta tela usa o projeto carregado no fluxo do sistema e aplica uma filtragem
            demonstrativa por constraints KBRS. O custo exibido é o acréscimo estimado da
            alternativa; quando o valor cadastrado já parece ser o custo da opção, ele é usado
            diretamente para evitar interpretar gasto como economia.
          </p>
        </div>

        <UiButton :disabled="!currentProjectCustomization" @click="goToOptions">
          Usar perfil no fluxo
        </UiButton>
      </div>
    </section>

    <section v-if="!currentProjectCustomization" class="max-w-4xl mx-auto p-10 text-center">
      <div class="border-2 border-black p-8 bg-gray-50">
        <h2 class="text-2xl font-semibold text-black">Nenhum projeto selecionado</h2>
        <p class="mt-3 text-gray-600">
          Selecione um projeto com schema de customização para visualizar a filtragem KBRS.
        </p>
        <UiButton class="mt-6" @click="router.push('/preflight')"> Selecionar projeto </UiButton>
      </div>
    </section>

    <section
      v-else
      class="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-6 p-6 md:p-10"
    >
      <aside class="lg:sticky lg:top-6 h-fit cza-card">
        <div class="border-b-2 border-black bg-gray-50 p-4">
          <h2 class="text-xl font-semibold uppercase">Perfil / Problema</h2>
          <p class="text-sm text-gray-600 mt-1">{{ currentProject?.name }}</p>
          <p class="text-xs text-gray-500 mt-1">
            Casa base: {{ currencyFormatter.format(baseCost) }}
          </p>
        </div>

        <div class="p-4 space-y-5">
          <div class="grid grid-cols-2 gap-4">
            <label class="block">
              <span class="text-xs font-semibold uppercase text-gray-500">Acréscimo máx.</span>
              <input
                v-model.number="profile.maxDeltaCost"
                type="number"
                min="0"
                class="cza-control mt-1"
              />
            </label>

            <label class="block">
              <span class="text-xs font-semibold uppercase text-gray-500"
                >Área total máx. (m²)</span
              >
              <input
                v-model.number="profile.maxTotalArea"
                type="number"
                min="0"
                step="0.01"
                class="cza-control mt-1"
              />
            </label>
          </div>

          <label class="block">
            <span class="text-xs font-semibold uppercase text-gray-500">Número de moradores</span>
            <input
              v-model.number="profile.residentsCount"
              type="number"
              min="1"
              class="cza-control mt-1"
            />
          </label>

          <div class="space-y-3">
            <label class="flex items-center gap-3">
              <input v-model="profile.hasVehicle" type="checkbox" class="h-5 w-5" />
              <span class="font-semibold">Família possui veículo/garagem</span>
            </label>
            <label class="flex items-center gap-3">
              <input v-model="profile.spaceFront" type="checkbox" class="h-5 w-5" />
              <span class="font-semibold">Há recuo frontal disponível</span>
            </label>
            <label class="flex items-center gap-3">
              <input v-model="profile.spaceSide" type="checkbox" class="h-5 w-5" />
              <span class="font-semibold">Há recuo lateral disponível</span>
            </label>
            <label class="flex items-center gap-3">
              <input v-model="profile.spaceBack" type="checkbox" class="h-5 w-5" />
              <span class="font-semibold">Há espaço nos fundos</span>
            </label>
          </div>

          <div class="border-2 border-dashed border-gray-300 p-3 bg-gray-50">
            <p class="text-xs font-semibold uppercase text-gray-500 mb-2">
              Itens do espaço-problema
            </p>
            <ul class="space-y-1 text-xs font-mono text-gray-700">
              <li v-for="item in problemSpaceItems" :key="item">{{ item }}</li>
            </ul>
          </div>
        </div>
      </aside>

      <div class="space-y-6">
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div class="border-2 border-black bg-green-50 p-4">
            <p class="text-xs font-semibold uppercase text-green-700">Viáveis</p>
            <p class="text-4xl font-semibold">{{ validSelections.length }}</p>
          </div>
          <div class="border-2 border-black bg-red-50 p-4">
            <p class="text-xs font-semibold uppercase text-red-700">Bloqueadas</p>
            <p class="text-4xl font-semibold">{{ blockedSelections.length }}</p>
          </div>
          <div class="border-2 border-black bg-gray-50 p-4">
            <p class="text-xs font-semibold uppercase text-gray-600">Total analisado</p>
            <p class="text-4xl font-semibold">{{ evaluatedSelections.length }}</p>
          </div>
        </div>

        <div class="cza-card">
          <div class="border-b-2 border-black bg-gray-50 p-4">
            <h2 class="text-xl font-semibold uppercase">Resultado da filtragem</h2>
            <p class="text-sm text-gray-600">
              As alternativas passam apenas quando todas as hard constraints são satisfeitas.
            </p>
          </div>

          <div class="divide-y-2 divide-black">
            <article
              v-for="item in evaluatedSelections"
              :key="item.selection.id"
              class="p-4 md:p-5"
              :class="item.isValid ? 'bg-white' : 'bg-gray-50'"
            >
              <div class="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
                <div>
                  <div class="flex flex-wrap items-center gap-2">
                    <span
                      class="px-2 py-1 text-xs font-semibold uppercase"
                      :class="
                        item.isValid ? 'bg-green-200 text-green-900' : 'bg-red-200 text-red-900'
                      "
                    >
                      {{ item.isValid ? 'Viável' : 'Bloqueada' }}
                    </span>
                    <span class="text-xs font-mono text-gray-500">{{ item.selection.id }}</span>
                  </div>

                  <h3 class="mt-2 text-2xl font-semibold text-black">{{ item.selection.label }}</h3>
                  <p class="mt-1 text-gray-600">
                    {{ item.selection.description || 'Sem descrição cadastrada.' }}
                  </p>

                  <div class="mt-3 flex flex-wrap gap-2">
                    <span
                      v-for="tag in item.selection.tags ?? []"
                      :key="tag"
                      class="bg-gray-200 text-gray-800 px-2 py-1 text-xs font-mono"
                    >
                      {{ tagNames[tag] ?? tag }}
                    </span>
                  </div>
                </div>

                <div class="grid grid-cols-2 gap-2 text-sm md:min-w-72">
                  <div class="border border-gray-300 p-2">
                    <p class="text-xs uppercase font-semibold text-gray-500">Custo estimado</p>
                    <p class="font-semibold text-red-600">
                      +{{ currencyFormatter.format(item.incrementalCost) }}
                    </p>
                    <p class="mt-1 text-[11px] text-gray-500">
                      Valor cadastrado: {{ currencyFormatter.format(item.totalCost) }}
                    </p>
                  </div>
                  <div class="border border-gray-300 p-2">
                    <p class="text-xs uppercase font-semibold text-gray-500">Área total</p>
                    <p class="font-semibold">{{ item.totalArea.toFixed(2) }} m²</p>
                  </div>
                </div>
              </div>

              <div class="mt-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
                <div
                  v-for="check in item.checks"
                  :key="check.label"
                  class="border p-3"
                  :class="check.valid ? 'border-green-300 bg-green-50' : 'border-red-300 bg-red-50'"
                >
                  <p
                    class="font-semibold text-sm"
                    :class="check.valid ? 'text-green-800' : 'text-red-800'"
                  >
                    {{ check.valid ? '✓' : '×' }} {{ check.label }}
                  </p>
                  <p class="text-xs text-gray-600 mt-1">{{ check.detail }}</p>
                </div>
              </div>
            </article>

            <UiFeedback
              v-if="evaluatedSelections.length === 0"
              mode="empty"
              title="Nenhuma alternativa cadastrada"
              description="Este projeto ainda não possui alternativas para analisar."
            />
          </div>
        </div>
      </div>
    </section>
  </main>
</template>
