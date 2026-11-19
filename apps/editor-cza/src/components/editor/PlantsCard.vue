<script setup lang="ts">
import { UiPanel, UiButton, UiFeedback } from '@cza/ui'
import { defineEmits, defineProps } from 'vue'
import type { Selection } from '@/types/types.ts'

const props = defineProps<{
  selections: Selection[]
  hasBaseFile: boolean
}>()

const emit = defineEmits<{
  editIfc: [id: string]
  uploadImage: [id: string]
  editSelection: [selection: Selection]
  deleteSelection: [index: number]
  addSelection: []
}>()
</script>

<template>
  <UiPanel title="Seleções (Planta)" class="lg:col-span-3">
    <p v-if="!hasBaseFile" class="cza-help">Defina o IFC base para associar arquivos às plantas.</p>
    <UiFeedback v-if="!selections.length" mode="empty" title="Sem seleções adicionadas" />
    <ul v-else class="cza-editor-list">
      <li v-for="(selection, index) in selections" :key="selection.id" class="cza-editor-row">
        <div class="cza-editor-row-title">
          {{ selection.label }}
          <div class="cza-action-group">
            <span class="cza-editor-badge">{{
              selection.hasImage ? 'Imagem gerada' : 'Sem imagem'
            }}</span>
            <span class="cza-editor-badge">{{
              selection.hasIfc ? 'IFC associado' : 'Sem IFC'
            }}</span>
          </div>
        </div>
        <div class="cza-action-group">
          <UiButton
            :disabled="!hasBaseFile"
            :aria-label="`Associar ou editar IFC de ${selection.label}`"
            @click="emit('editIfc', selection.id)"
            >{{ selection.hasIfc && selection.hasImage ? 'Editar IFC' : 'Associar IFC' }}</UiButton
          >
          <UiButton
            :aria-label="`Enviar imagem de ${selection.label}`"
            @click="emit('uploadImage', selection.id)"
            >Imagem</UiButton
          >
          <UiButton
            :aria-label="`Editar planta ${selection.label}`"
            @click="emit('editSelection', selection)"
            >Editar</UiButton
          >
          <UiButton
            variant="danger"
            :aria-label="`Excluir planta ${selection.label}`"
            @click="emit('deleteSelection', index)"
            >Excluir</UiButton
          >
        </div>
      </li>
    </ul>
    <template #footer
      ><UiButton variant="primary" @click="emit('addSelection')"
        >Adicionar Seleção</UiButton
      ></template
    >
  </UiPanel>
</template>
