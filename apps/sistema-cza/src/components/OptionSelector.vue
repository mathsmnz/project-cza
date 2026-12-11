<template>
  <div class="flex flex-col border-black">
    <div class="cza-section-header sticky top-0 z-10 shrink-0 p-6">
      <h1 class="text-2xl font-semibold text-gray-900">Escolha o Tipo de Mudança</h1>
      <p class="mt-1 text-sm text-gray-600">
        Será possível alterar sua escolha mais tarde na opção
        <strong class="font-semibold text-gray-800">"Redefinir o tipo de mudança"</strong>.
      </p>
    </div>

    <!-- Options Section -->
    <div class="p-6 space-y-4 bg-white">
      <UiFeedback
        v-if="!options.length"
        mode="empty"
        title="Nenhuma opção disponível"
        description="Selecione um projeto com opções de customização para continuar."
      />
      <div
        v-for="(option, index) in options"
        :key="index"
        class="cza-choice p-4 transition-colors"
        :class="{
          'cza-choice--selected': selectedGroups.includes(option.id),
          'ring-2 ring-black bg-amber-50': highlightedGroups.includes(option.id),
          'bg-white': !selectedGroups.includes(option.id) && activeGroups.includes(option.id) && !highlightedGroups.includes(option.id),
          'opacity-60 cursor-not-allowed bg-gray-50': !activeGroups.includes(option.id),
        }"
      >
        <!-- Main Option -->
        <label class="flex items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            :name="option.id"
            :value="option.id"
            v-model="selectedGroups"
            class="h-5 w-5 accent-black disabled:cursor-not-allowed disabled:text-gray-400"
            :disabled="!activeGroups.includes(option.id)"
          />
          <span class="text-lg font-semibold text-gray-800">{{ option.label }}</span>
        </label>

        <!-- Nested Combos -->
        <div
          v-for="(combo, comboIndex) in option.combos"
          :key="comboIndex"
          class="pl-8 pt-3 space-y-2"
        >
          <label
            class="flex items-center gap-2 cursor-pointer rounded px-1.5 py-0.5 transition-colors"
            :class="highlightedCombos.includes(combo.associated) ? 'bg-amber-100 ring-1 ring-black' : ''"
          >
            <input
              type="checkbox"
              :name="combo.id"
              :value="combo.associated"
              v-model="selectedCombos"
              :disabled="
                !selectedGroups.includes(option.id) || !activeCombos.includes(combo.associated)
              "
              class="h-4 w-4 accent-black disabled:cursor-not-allowed disabled:bg-gray-300"
            />
            <span
              :class="{
                'text-gray-700':
                  selectedGroups.includes(option.id) && activeCombos.includes(combo.associated),
                'text-gray-400':
                  !selectedGroups.includes(option.id) || !activeCombos.includes(combo.associated),
              }"
            >
              {{ combo.label }}
            </span>
          </label>
        </div>
      </div>
    </div>

    <div class="cza-section-footer sticky bottom-0 z-10 shrink-0 flex flex-col gap-2 p-4">
      <p
        v-if="selectedCombos.length > 0 && !canProceed"
        class="text-xs text-amber-800 bg-amber-50 border border-amber-300 px-2.5 py-1.5"
      >
        {{
          !matchedSelection
            ? 'Combinação incompleta: selecione as demais opções compatíveis para continuar.'
            : 'Esta combinação ainda não possui planta ou modelo IFC publicado.'
        }}
      </p>
      <div class="flex flex-wrap gap-3">
        <UiButton class="flex-1" :disabled="!canProceed" @click="submitForm">Prosseguir</UiButton>
        <UiButton variant="secondary" @click="resetForm">Redefinir</UiButton>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/* eslint-disable @typescript-eslint/no-unused-vars */
import { UiButton, UiFeedback } from '@cza/ui'
import { useRouter } from 'vue-router'
import { ref, watch, computed } from 'vue'
import { storeToRefs } from 'pinia'
import type { Group, Selection } from '@/types/types'
import { useTelemetryStore } from '@/stores/telemetry.ts'
import { useProjectsStore } from '@/stores/projects.ts'
import { useRecommendationStore } from '@/stores/recommendation.ts'

interface Props {
  optionsData: Group[]
  selectionsData: Selection[]
  modelValue?: string[]
  highlightedGroups?: string[]
  highlightedCombos?: string[]
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: () => [],
  highlightedGroups: () => [],
  highlightedCombos: () => [],
})

const emit = defineEmits<{
  'update:modelValue': [value: string[]]
}>()

const router = useRouter()

const options = ref(props.optionsData)
const selections = ref(props.selectionsData)
const selectedGroups = ref<string[]>([])
const selectedCombos = ref<string[]>([...props.modelValue])

const telemetryStore = useTelemetryStore()
const projectStore = useProjectsStore()

const activeGroups = ref<string[]>([])
const activeCombos = ref<string[]>([])

const recommendationStore = useRecommendationStore()
const { activeSelectionIds } = storeToRefs(recommendationStore)
// Watch for props updates (e.g. project change or initial load after API responds)
watch(
  () => props.optionsData,
  (newOptions) => {
    options.value = newOptions
    activeGroups.value = [...newOptions.map((option) => option.id)]
    activeCombos.value = [
      ...newOptions.flatMap((option) => option.combos.map((combo) => combo.associated)),
    ]
    selectedGroups.value = []
    selectedCombos.value = []
    updateActiveState()
  },
  { immediate: true },
)

watch(
  () => props.selectionsData,
  (newSelections) => {
    selections.value = newSelections
    updateActiveState()
  },
  { immediate: true },
)

const matchedSelection = computed(() => {
  if (selectedCombos.value.length === 0) return null
  const target = [...selectedCombos.value].sort().join(',')
  return (
    selections.value.find(
      (sel) => [...sel.relatedCombos].sort().join(',') === target,
    ) ?? null
  )
})

const canProceed = computed(() => {
  if (!matchedSelection.value) return false
  return matchedSelection.value.hasImage !== false && matchedSelection.value.hasIfc !== false
})

function updateActiveState() {
  const newActiveGroups = new Set<string>()
  const newActiveCombos = new Set<string>()

  if (selectedGroups.value.length === 0 && selectedCombos.value.length === 0) {
    selections.value.forEach((s) => {
      s.relatedGroups.forEach((g) => newActiveGroups.add(g))
      s.relatedCombos.forEach((c) => newActiveCombos.add(c))
    })
    activeGroups.value = [...newActiveGroups]
    activeCombos.value = [...newActiveCombos]
    return
  }

  selections.value.forEach((selection) => {
    const hasAllGroups = selectedGroups.value.every((sg) => selection.relatedGroups.includes(sg))
    const hasAllCombos = selectedCombos.value.every((sc) => selection.relatedCombos.includes(sc))

    if (hasAllGroups && hasAllCombos) {
      selection.relatedGroups.forEach((g) => newActiveGroups.add(g))
      selection.relatedCombos.forEach((c) => newActiveCombos.add(c))
    }
  })

  activeGroups.value = [...newActiveGroups]
  activeCombos.value = [...newActiveCombos]
}

watch(
  () => props.modelValue,
  (incoming) => {
    const next = [...(incoming ?? [])]
    const currentSig = [...selectedCombos.value].sort().join(',')
    const nextSig = [...next].sort().join(',')
    if (currentSig === nextSig) return

    const owningGroups = new Set<string>()
    for (const opt of options.value) {
      if (opt.combos.some((c) => next.includes(c.associated))) {
        owningGroups.add(opt.id)
      }
    }
    selectedGroups.value = [...owningGroups]
    selectedCombos.value = next
    updateActiveState()
  },
)

// Track group selections
watch(selectedGroups, (newGroups, oldGroups) => {
  const removedGroups = oldGroups?.filter((g) => !newGroups.includes(g)) || []
  if (removedGroups.length > 0) {
    const combosToRemove = props.optionsData
      .filter((opt) => removedGroups.includes(opt.id))
      .flatMap((opt) => opt.combos.map((c) => c.associated))

    if (combosToRemove.length > 0) {
      selectedCombos.value = selectedCombos.value.filter((c) => !combosToRemove.includes(c))
    }
  }

  newGroups.forEach((groupId) => {
    if (!oldGroups?.includes(groupId)) {
      telemetryStore.trackGroupSelection(groupId)
    }
  })
  updateActiveState()
})

// Track combo selections
watch(selectedCombos, (newCombos, oldCombos) => {
  newCombos.forEach((comboId) => {
    if (!oldCombos?.includes(comboId)) {
      telemetryStore.trackComboSelection(comboId)
    }
  })

  oldCombos?.forEach((comboId) => {
    if (!newCombos.includes(comboId)) {
      telemetryStore.trackAbandonedSelection(comboId)
    }
  })

  activeSelectionIds.value = matchedSelection.value ? [matchedSelection.value.id] : []
  emit('update:modelValue', newCombos)
  updateActiveState()
})

const resetForm = () => {
  selectedGroups.value = []
  selectedCombos.value = []
  activeGroups.value = [...props.optionsData.map((option) => option.id)]
  activeCombos.value = [
    ...props.optionsData.flatMap((option) => option.combos.map((combo) => combo.associated)),
  ]

  telemetryStore.trackReset()
  updateActiveState()
}

const submitForm = () => {
  telemetryStore.setFinalSelection(selectedCombos.value)
  console.log('Formulário enviado!', selectedCombos.value)
  router.push('/validation')
}
</script>
