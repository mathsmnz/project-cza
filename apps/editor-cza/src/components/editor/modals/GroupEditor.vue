<template>
  <UiDialog title="Editar Grupo" @close="$emit('cancel')">
    <form class="cza-editor-form" @submit.prevent="saveChanges">
      <div class="cza-dialog-body">
        <UiField v-slot="field" label="Texto do Grupo" required
          ><input
            :id="field.id"
            type="text"
            v-model="groupData.label"
            required
            class="cza-control"
            placeholder="Ex: Acabamentos Premium"
        /></UiField>

        <!-- Tags Input -->
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-2">
            Atribuir Tags Estruturadas
          </label>

          <div v-if="isLoadingTags" class="text-xs text-gray-500 py-2">Carregando tags...</div>

          <div v-else-if="availableTags.length === 0" class="text-xs text-gray-500 py-2 italic">
            Nenhuma tag cadastrada neste projeto. Acesse 'Gerenciar Tags' no painel principal.
          </div>

          <div
            v-else
            class="space-y-3 max-h-40 overflow-y-auto border border-gray-200 p-3 bg-gray-50"
          >
            <div v-for="tag in availableTags" :key="tag.id" class="flex items-center">
              <input
                :id="'tag-' + tag.id"
                type="checkbox"
                :value="tag.id"
                v-model="selectedTags"
                class="h-4 w-4 text-black focus:ring-2 focus:ring-black border-gray-300 mr-2 rounded"
              />
              <label
                :for="'tag-' + tag.id"
                class="text-sm text-gray-700 flex-1 flex items-center justify-between cursor-pointer"
              >
                <span class="font-mono font-medium">{{ tag.name }}</span>
                <span class="cza-editor-badge">
                  {{ tag.category }}
                </span>
              </label>
            </div>
          </div>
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
import { ref, onMounted } from 'vue'
import { fetchAllTagsForProject } from '@/api/axios'
import type { TagResponse } from '@/types/types'

export default {
  components: { UiDialog, UiButton, UiField, UiFeedback },
  props: {
    group: {
      type: Object,
      required: true,
    },
    projectId: {
      type: String,
      required: true,
    },
  },
  setup(props, { emit }) {
    // Create a reactive copy of the input group to avoid direct mutation
    const groupData = ref({ ...props.group })

    const selectedTags = ref([...(props.group.tags || [])])
    const availableTags = ref<TagResponse[]>([])
    const isLoadingTags = ref(false)

    onMounted(async () => {
      if (props.projectId) {
        try {
          isLoadingTags.value = true
          availableTags.value = await fetchAllTagsForProject(props.projectId)
        } catch (e) {
          console.error('Failed to fetch tags', e)
        } finally {
          isLoadingTags.value = false
        }
      }
    })

    // Method to save changes and emit updated data
    const saveChanges = () => {
      groupData.value.tags = selectedTags.value
      emit('save', groupData.value)
    }

    return {
      groupData,
      selectedTags,
      availableTags,
      isLoadingTags,
      saveChanges,
    }
  },
}
</script>
