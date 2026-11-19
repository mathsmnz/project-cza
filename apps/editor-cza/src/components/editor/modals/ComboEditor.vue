<template>
  <UiDialog title="Editar Opção (Combo)" @close="$emit('cancel')">
    <form class="cza-editor-form" @submit.prevent="saveChanges">
      <div class="cza-dialog-body">
        <!-- Label Input -->
        <UiField v-slot="field" label="Texto da Opção" required
          ><input
            :id="field.id"
            type="text"
            v-model="comboData.label"
            required
            class="cza-control"
            placeholder="Ex: Adicionar Quarto"
        /></UiField>

        <!-- Associated Identifier Input -->
        <div>
          <label for="associated" class="block text-sm font-medium text-gray-700 mb-1">
            Identificador Único
          </label>
          <input
            id="associated"
            type="text"
            v-model="comboData.associated"
            required
            class="cza-control"
            placeholder="Ex: adicionarQuarto (sem espaços ou acentos)"
          />
          <p class="mt-1 text-xs text-gray-500">Usado internamente. Deve ser único.</p>
        </div>

        <!-- Compatible Combos Input -->
        <div>
          <label for="compat" class="block text-sm font-medium text-gray-700 mb-1">
            Opções Compatíveis
          </label>
          <input
            id="compat"
            type="text"
            v-model="compatString"
            class="cza-control"
            placeholder="Ex: adicionarGaragem, removerParede"
          />
          <p class="mt-1 text-xs text-gray-500">Separe os identificadores por vírgula.</p>
        </div>
      </div>

      <!-- Footer Actions -->
      <div class="cza-dialog-actions">
        <UiButton type="button" @click="$emit('cancel')"> Cancelar </UiButton>
        <UiButton variant="primary" type="submit"> Salvar Alterações </UiButton>
      </div>
    </form>
  </UiDialog>
</template>

<script lang="ts">
import { UiDialog, UiButton, UiField, UiFeedback } from '@cza/ui'
import { reactive, ref } from 'vue'

export default {
  components: { UiDialog, UiButton, UiField, UiFeedback },
  props: {
    combo: {
      type: Object,
      required: true,
    },
  },
  setup(props, { emit }) {
    const comboData = reactive({
      label: props.combo.label || '',
      associated: props.combo.associated || '',
      compat: props.combo.compat || [],
    })
    const compatString = ref(comboData.compat.join(', '))

    // Save changes method
    const saveChanges = () => {
      // Update the reactive comboData object
      comboData.compat = compatString.value
        .split(',')
        .map((item: string) => item.trim())
        .filter((item: string) => item)

      // Emit updated combo data
      emit('save', { ...comboData })
    }

    return {
      comboData,
      compatString,
      saveChanges,
    }
  },
}
</script>
