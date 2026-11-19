<template>
  <UiDialog title="Editar Planta" size="wide" @close="$emit('cancel', undefined)">
    <form class="cza-editor-form" @submit.prevent="saveChanges">
      <div class="cza-dialog-body">
        <!-- Label Input -->
        <UiField v-slot="field" label="Nome da Planta" required
          ><input
            :id="field.id"
            type="text"
            v-model="plantData.label"
            required
            class="cza-control"
            placeholder="Digite o nome da planta"
        /></UiField>

        <!-- Description Input -->
        <UiField v-slot="field" label="Descrição">
          <textarea
            :id="field.id"
            v-model="plantData.description"
            rows="3"
            class="cza-control"
            placeholder="Adicione uma descrição da planta (opcional)"
          ></textarea>
        </UiField>

        <!-- Exigências KBRS -->
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-2">
            Exigências KBRS (Hard Constraints)
          </label>

          <div class="space-y-3 border border-gray-200 p-3 bg-gray-50 text-sm">
            <div class="flex items-center">
              <input
                id="req-space-front"
                type="checkbox"
                v-model="constraints.requiresSpaceFront"
                class="h-4 w-4 text-black focus:ring-2 focus:ring-black border-gray-300 mr-2 rounded"
              />
              <label for="req-space-front" class="text-gray-700 cursor-pointer">
                Exige espaço frontal no terreno
              </label>
            </div>

            <div class="flex items-center">
              <input
                id="req-space-side"
                type="checkbox"
                v-model="constraints.requiresSpaceSide"
                class="h-4 w-4 text-black focus:ring-2 focus:ring-black border-gray-300 mr-2 rounded"
              />
              <label for="req-space-side" class="text-gray-700 cursor-pointer">
                Exige espaço lateral no terreno
              </label>
            </div>

            <div class="flex items-center">
              <input
                id="req-space-back"
                type="checkbox"
                v-model="constraints.requiresSpaceBack"
                class="h-4 w-4 text-black focus:ring-2 focus:ring-black border-gray-300 mr-2 rounded"
              />
              <label for="req-space-back" class="text-gray-700 cursor-pointer">
                Exige espaço nos fundos do terreno
              </label>
            </div>

            <div class="flex items-center">
              <input
                id="req-vehicle"
                type="checkbox"
                v-model="constraints.requiresVehicle"
                class="h-4 w-4 text-black focus:ring-2 focus:ring-black border-gray-300 mr-2 rounded"
              />
              <label for="req-vehicle" class="text-gray-700 cursor-pointer">
                Exige acesso a veículo (Garagem)
              </label>
            </div>

            <div class="mt-4 pt-4 border-t border-gray-200">
              <label for="min-residents" class="block text-gray-700 mb-1">
                Número mínimo de moradores atendidos
              </label>
              <input
                id="min-residents"
                type="number"
                min="0"
                v-model.number="constraints.minResidentsCount"
                class="cza-control"
                placeholder="Ex: 2"
              />
            </div>
          </div>
        </div>

        <!-- Tags (CBR) -->
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-2">
            Atribuir Tags Estruturadas (CBR)
          </label>
          <div class="space-y-4 max-h-60 overflow-y-auto border border-gray-200 p-4 bg-gray-50">
            <div v-if="loadingTags" class="text-sm text-gray-500">Carregando tags...</div>
            <div v-else-if="availableTags.length === 0" class="text-sm text-gray-500">
              Nenhuma tag encontrada no sistema.
            </div>

            <div v-else class="space-y-2">
              <div v-for="tag in availableTags" :key="tag.id" class="flex items-center">
                <input
                  :id="'tag-' + tag.id"
                  type="checkbox"
                  :value="tag.id"
                  v-model="selectedTags"
                  class="h-4 w-4 text-black focus:ring-2 focus:ring-black border-gray-300 mr-2 rounded"
                />
                <label :for="'tag-' + tag.id" class="text-sm text-gray-700 cursor-pointer flex-1">
                  {{ tag.name }}
                  <span class="ml-2 text-xs font-mono text-gray-500 bg-gray-200 px-1 rounded">
                    {{ tag.category }}
                  </span>
                </label>
              </div>
            </div>
          </div>
        </div>

        <!-- Cost and Area -->
        <div class="grid grid-cols-3 gap-4">
          <UiField v-slot="field" label="Área (m²)"
            ><input
              :id="field.id"
              type="number"
              step="0.01"
              v-model.number="plantData.area"
              class="cza-control"
              placeholder="Calculado"
              title="Área extraída automaticamente pelo IFC ou inserida manualmente"
          /></UiField>

          <UiField v-slot="field" label="Custo Total (R$)"
            ><input
              :id="field.id"
              type="number"
              step="0.01"
              v-model.number="plantData.cost"
              class="cza-control"
              placeholder="0.00"
              readonly
          /></UiField>
        </div>

        <!-- ID Field (Readonly + Copy) -->
        <div>
          <label for="plantId" class="block text-sm font-medium text-gray-700 mb-1">
            ID da Planta (Gerado)
          </label>
          <div class="flex items-center">
            <input id="plantId" type="text" :value="plantData.id" readonly class="cza-control" />
            <UiButton
              type="button"
              @click="copyToClipboard"
              title="Copiar ID"
              aria-label="Copiar ID da planta"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                class="h-5 w-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                stroke-width="2"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
                />
              </svg>
            </UiButton>
          </div>
        </div>

        <!-- Combos Selection -->
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-2"> Associar Combinações </label>
          <div class="space-y-4 max-h-60 overflow-y-auto border border-gray-200 p-4 bg-gray-50">
            <div v-for="group in availableCombos" :key="group.id">
              <!-- Group Label and Checkbox -->
              <div class="flex items-center mb-2">
                <input
                  :id="'group-' + group.id"
                  type="checkbox"
                  :value="group.id"
                  v-model="selectedGroups"
                  class="h-4 w-4 text-black focus:ring-2 focus:ring-black border-gray-300 mr-2 rounded"
                />
                <label
                  :for="'group-' + group.id"
                  class="font-semibold text-gray-700 cursor-pointer"
                >
                  {{ group.label }}
                </label>
              </div>

              <!-- Combos for Group -->
              <div class="pl-4 space-y-2">
                <div
                  v-for="combo in group.combos"
                  :key="combo.associated"
                  class="flex items-center"
                >
                  <input
                    :id="'combo-' + combo.associated"
                    type="checkbox"
                    :value="combo.associated"
                    v-model="selectedCombos"
                    class="h-4 w-4 text-black focus:ring-2 focus:ring-black border-gray-300 mr-2"
                  />
                  <label :for="'combo-' + combo.associated" class="text-sm text-gray-600"
                    >({{ combo.associated }}) {{ combo.label }}</label
                  >
                </div>
                <div
                  v-if="!group.combos || group.combos.length === 0"
                  class="pl-4 text-sm text-gray-400 italic"
                >
                  Nenhuma opção neste grupo.
                </div>
              </div>
            </div>
            <div
              v-if="!availableCombos || availableCombos.length === 0"
              class="text-center text-gray-500 py-4"
            >
              Não há grupos/combos disponíveis para associar.
            </div>
          </div>
        </div>
      </div>

      <!-- Footer Actions -->
      <div class="cza-dialog-actions">
        <UiButton type="button" @click="$emit('cancel', undefined)"> Cancelar </UiButton>
        <UiButton variant="primary" type="submit"> Salvar Alterações </UiButton>
      </div>
    </form>
  </UiDialog>
</template>

<script setup lang="ts">
import { UiDialog, UiButton, UiField, UiFeedback } from '@cza/ui'
import { ref, reactive, watch, onMounted } from 'vue'
import type { KbrsConstraints } from '@/types/types'

// Define props
const props = defineProps<{
  selection: {
    id: string
    label: string
    description: string
    relatedCombos: string[]
    relatedGroups: string[]
    groupIds?: string[]
    comboIds?: string[]
    cost?: number
    area?: number
    constraints?: KbrsConstraints
    tags?: string[]
  }
  availableCombos: any[]
  projectId: string
  baseValue: number
}>()

// Define emits
const emit = defineEmits<{
  (e: 'save', data: any): void
  (e: 'cancel', data?: any): void
}>()

// Reactive data for the modal form
const plantData = reactive({
  id: props.selection.id || '',
  label: props.selection.label || '',
  description: props.selection.description || '',
  relatedCombos: props.selection.relatedCombos || [],
  relatedGroups: props.selection.relatedGroups || [],
  cost: props.selection.cost || 0,
  area: props.selection.area || 0,
})

const constraints = reactive<KbrsConstraints>({
  requiresSpaceFront: props.selection.constraints?.requiresSpaceFront || false,
  requiresSpaceSide: props.selection.constraints?.requiresSpaceSide || false,
  requiresSpaceBack: props.selection.constraints?.requiresSpaceBack || false,
  requiresVehicle: props.selection.constraints?.requiresVehicle || false,
  minResidentsCount: props.selection.constraints?.minResidentsCount || 0,
})

const selectedGroups = ref([...(props.selection.groupIds || [])])
const selectedCombos = ref([...(props.selection.comboIds || [])])
const selectedTags = ref<string[]>([...(props.selection.tags || [])])
const availableTags = ref<any[]>([])
const loadingTags = ref(false)

watch(
  () => plantData.area,
  (newArea) => {
    plantData.cost = Number(((newArea || 0) * props.baseValue).toFixed(2))
  },
  { immediate: true },
)

// Watch props to update selected values
watch(
  () => [props.selection.relatedGroups, props.selection.relatedCombos, props.availableCombos],
  ([newGroups, newCombos, availableCombos]) => {
    const groups = newGroups ? [...(newGroups as string[])] : []
    const combos = newCombos ? [...(newCombos as string[])] : []

    if (combos.length > 0 && availableCombos && Array.isArray(availableCombos)) {
      const requiredGroups = availableCombos
        .filter((group) => group.combos.some((c: any) => combos.includes(c.associated)))
        .map((g) => g.id)

      requiredGroups.forEach((gId) => {
        if (!groups.includes(gId)) {
          groups.push(gId)
        }
      })
    }

    selectedGroups.value = groups
    selectedCombos.value = combos
  },
  { immediate: true },
)

watch(selectedCombos, (newCombos, oldCombos) => {
  if (!oldCombos) return
  const addedCombos = newCombos.filter((c) => !oldCombos.includes(c))
  if (addedCombos.length > 0) {
    const groupIdsToAdd = props.availableCombos
      .filter((group) => group.combos.some((c: any) => addedCombos.includes(c.associated)))
      .map((g) => g.id)

    groupIdsToAdd.forEach((gId) => {
      if (!selectedGroups.value.includes(gId)) {
        selectedGroups.value.push(gId)
      }
    })
  }
})

const saveChanges = () => {
  plantData.relatedCombos = selectedCombos.value
  plantData.relatedGroups = selectedGroups.value

  emit('save', { ...plantData, constraints: { ...constraints }, tags: selectedTags.value })
}

import { fetchAllTagsForProject } from '@/api/axios'

onMounted(async () => {
  console.log('Available Combos:', props.availableCombos)

  loadingTags.value = true
  try {
    const response = await fetchAllTagsForProject(props.projectId)
    availableTags.value = response || []
  } catch (error) {
    console.error('Failed to load tags', error)
  } finally {
    loadingTags.value = false
  }
})

// Copy to clipboard
const copyToClipboard = () => {
  navigator.clipboard.writeText(plantData.id).then(() => {
    alert('ID copiado para a área de transferência!')
  })
}
</script>
