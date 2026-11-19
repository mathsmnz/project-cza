<template>
  <UiDialog title="Configuração da Casa Base" :busy="busy" @close="$emit('cancel')">
    <form class="cza-editor-form" @submit.prevent="saveChanges">
      <div class="cza-dialog-body">
        <UiFeedback v-if="error" mode="error" :title="error" />
        <UiFeedback mode="info" title="Valores da casa base">
          Esses valores definem o ponto de partida do projeto (ex: orçamento inicial). O KBRS
          bloqueará opções se a soma (Base + Módulos) ultrapassar o perfil do usuário.
        </UiFeedback>

        <!-- Base File ID -->
        <UiField v-slot="field" label="Arquivo IFC Base"
          ><input :id="field.id" type="text" :value="baseIfcFileId" readonly class="cza-control"
        /></UiField>

        <!-- Base Area -->
        <UiField v-slot="field" label="Área Base (m²)" required
          ><input
            :id="field.id"
            type="number"
            step="0.01"
            v-model.number="localArea"
            class="cza-control"
            placeholder="Ex: 45.00"
            required
          />
          <p class="text-xs text-gray-500 mt-1" v-if="!localArea">
            O valor lido automaticamente do arquivo ifc será pré-preenchido se existir.
          </p>
        </UiField>

        <!-- Base Value -->
        <UiField v-slot="field" label="Valor Base (R$ / m²)" required>
          <input
            :id="field.id"
            type="number"
            step="0.01"
            v-model.number="localBaseValue"
            class="cza-control"
            placeholder="Ex: 1500.00"
            required
        /></UiField>

        <!-- Base Cost -->
        <UiField v-slot="field" label="Custo Total da Casa Base (R$)" required
          ><input
            :id="field.id"
            type="number"
            step="0.01"
            v-model.number="localCost"
            class="cza-control"
            placeholder="Ex: 85000.00"
            required
        /></UiField>

        <!-- Base Residents -->
        <UiField v-slot="field" label="Moradores da Casa Base (Capacidade Inicial)" required
          ><input
            :id="field.id"
            type="number"
            min="0"
            step="1"
            v-model.number="localResidents"
            class="cza-control"
            placeholder="Ex: 2"
            required
        /></UiField>
      </div>

      <!-- Footer Actions -->
      <div class="cza-dialog-actions">
        <UiButton :disabled="busy" type="button" @click="$emit('cancel')"> Cancelar </UiButton>
        <UiButton :disabled="busy" variant="primary" type="submit"> Salvar </UiButton>
      </div>
    </form>
  </UiDialog>
</template>

<script setup lang="ts">
import { UiDialog, UiButton, UiField, UiFeedback } from '@cza/ui'
import { ref, watch } from 'vue'

const props = defineProps<{
  busy?: boolean
  error?: string
  baseCost: number | null
  baseValue: number | null
  baseArea: number | null
  baseResidents: number | null
  baseIfcFileId: string
}>()

const emit = defineEmits<{
  (
    e: 'save',
    payload: {
      baseCost: number
      baseValue: number
      baseArea: number
      baseResidents: number
      baseIfcFileId: string
    },
  ): void
  (e: 'cancel'): void
}>()

const localCost = ref<number | null>(props.baseCost)
const localBaseValue = ref<number | null>(props.baseValue)
const localArea = ref<number | null>(props.baseArea)
const localResidents = ref<number | null>(props.baseResidents)

watch([localBaseValue, localArea], ([newVal, newArea]) => {
  if (newVal != null && newArea != null) {
    localCost.value = parseFloat((newVal * newArea).toFixed(2))
  }
})

watch(
  () => props.baseArea,
  (newArea) => {
    if (newArea != null && localArea.value == null) {
      localArea.value = newArea
    }
  },
)

const saveChanges = () => {
  if (props.busy) return
  emit('save', {
    baseCost: localCost.value ?? 0,
    baseValue: localBaseValue.value ?? 0,
    baseArea: localArea.value ?? 0,
    baseResidents: localResidents.value ?? 0,
    baseIfcFileId: props.baseIfcFileId,
  })
}
</script>
