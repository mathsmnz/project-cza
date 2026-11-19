<script setup lang="ts">
import { UiPanel, UiButton, UiFeedback } from '@cza/ui'
import { defineProps, defineEmits, computed } from 'vue'
import type { Group } from '@/types/types.ts'

const props = defineProps<{
  selectedGroup: Group | null
}>()

const emit = defineEmits<{
  editCombo: [index: number]
  deleteCombo: [index: number]
  addCombo: []
}>()

const title = computed(() => {
  if (!props.selectedGroup) return 'Selecione um grupo para começar'
  return `Opções de "${props.selectedGroup.label}"`
})
</script>

<template>
  <UiPanel :title="title" class="lg:col-span-2">
    <UiFeedback v-if="!selectedGroup" mode="empty" title="Selecione um grupo para ver as opções" />
    <UiFeedback
      v-else-if="!selectedGroup.combos.length"
      mode="empty"
      title="Sem opções para este grupo"
    />
    <ul v-else class="cza-editor-list">
      <li
        v-for="(combo, index) in selectedGroup.combos"
        :key="combo.id || index"
        class="cza-editor-row"
      >
        <span class="cza-editor-row-title">{{ combo.label }}</span>
        <div class="cza-action-group">
          <UiButton :aria-label="`Editar opção ${combo.label}`" @click="emit('editCombo', index)"
            >Editar</UiButton
          >
          <UiButton
            variant="danger"
            :aria-label="`Excluir opção ${combo.label}`"
            @click="emit('deleteCombo', index)"
            >Excluir</UiButton
          >
        </div>
      </li>
    </ul>
    <template #footer
      ><UiButton variant="primary" :disabled="!selectedGroup" @click="emit('addCombo')"
        >Adicionar opção</UiButton
      ></template
    >
  </UiPanel>
</template>
