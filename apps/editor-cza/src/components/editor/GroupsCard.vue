<script setup lang="ts">
import { UiPanel, UiButton, UiFeedback } from '@cza/ui'
import { defineProps, defineEmits } from 'vue'
import type { Group } from '@/types/types.ts'

const props = defineProps<{
  groups: Group[]
  selectedGroup: Group | null
}>()

const emit = defineEmits<{
  selectGroup: [group: Group]
  editGroup: [group: Group]
  addGroup: []
  deleteGroup: []
}>()
</script>

<template>
  <UiPanel title="Grupos" class="lg:col-span-1">
    <UiFeedback v-if="!groups.length" mode="empty" title="Sem grupos adicionados" />
    <ul v-else class="cza-editor-list">
      <li v-for="group in groups" :key="group.id" class="cza-editor-row">
        <UiButton
          class="cza-editor-row-title"
          :variant="group.id === selectedGroup?.id ? 'primary' : 'secondary'"
          :aria-pressed="group.id === selectedGroup?.id"
          @click="emit('selectGroup', group)"
          >{{ group.label }}</UiButton
        >
        <UiButton :aria-label="`Editar grupo ${group.label}`" @click="emit('editGroup', group)"
          >Editar</UiButton
        >
      </li>
    </ul>
    <template #footer
      ><div class="cza-action-group">
        <UiButton variant="primary" @click="emit('addGroup')">Adicionar Grupo</UiButton>
        <UiButton variant="danger" :disabled="!selectedGroup" @click="emit('deleteGroup')"
          >Apagar Grupo</UiButton
        >
      </div></template
    >
  </UiPanel>
</template>
