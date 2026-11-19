<template>
  <UiDialog
    title="Gerenciar Tags do Projeto"
    size="wide"
    :busy="isCreating || !!isDeleting"
    @close="$emit('close')"
  >
    <div class="cza-dialog-body">
      <UiFeedback v-if="feedback" :mode="feedback.mode" :title="feedback.message" />
      <form class="grid gap-4" @submit.prevent="handleCreateTag">
        <h3 class="font-bold">Criar Nova Tag</h3>
        <UiField v-slot="field" label="Nome da Tag" hint="Exemplo: orcamento_baixo" required>
          <input
            :id="field.id"
            :aria-describedby="field.describedBy"
            v-model="newTag.name"
            class="cza-control"
            required
            :disabled="isCreating"
          />
        </UiField>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <UiField v-slot="field" label="Categoria">
            <select
              :id="field.id"
              v-model="newTag.category"
              class="cza-control"
              :disabled="isCreating"
            >
              <option value="CONSTRAINT">Restrição (CONSTRAINT)</option>
              <option value="AESTHETIC">Estética (AESTHETIC)</option>
              <option value="FUNCTIONAL">Funcional (FUNCTIONAL)</option>
            </select>
          </UiField>
          <UiField v-slot="field" label="Escopo">
            <select
              :id="field.id"
              v-model="newTag.scope"
              class="cza-control"
              :disabled="isCreating"
            >
              <option value="PROJECT_SPECIFIC">Específico do Projeto</option>
              <option value="GLOBAL">Global (Todos os projetos)</option>
            </select>
          </UiField>
        </div>
        <UiButton variant="primary" type="submit" :busy="isCreating" :disabled="!!isDeleting"
          >Adicionar Tag</UiButton
        >
      </form>
      <h3 class="font-bold">Tags Disponíveis</h3>
      <UiFeedback v-if="isLoading" mode="loading" title="Carregando tags…" />
      <UiFeedback v-else-if="!tags.length" mode="empty" title="Nenhuma tag encontrada">
        <UiButton @click="loadTags">Atualizar lista</UiButton>
      </UiFeedback>
      <ul v-else class="cza-editor-list">
        <li v-for="tag in tags" :key="tag.id" class="cza-editor-row">
          <div class="cza-editor-row-title">
            {{ tag.name }}
            <div class="cza-action-group">
              <span class="cza-editor-badge">{{ tag.category }}</span>
              <span class="cza-editor-badge">{{
                tag.scope === 'GLOBAL' ? 'Global' : 'Projeto'
              }}</span>
            </div>
            <p class="cza-help">ID: {{ tag.id }}</p>
          </div>
          <UiButton
            variant="danger"
            :aria-label="`Excluir tag ${tag.name}`"
            :busy="isDeleting === tag.id"
            :disabled="isCreating || !!isDeleting"
            @click="handleDeleteTag(tag.id)"
            >Excluir</UiButton
          >
        </li>
      </ul>
    </div>
  </UiDialog>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { UiDialog, UiButton, UiField, UiFeedback } from '@cza/ui'
import { fetchAllTagsForProject, createTag, deleteTag } from '@/api/axios'
import type { TagResponse, CreateTagRequest, TagCategory, TagScope } from '@/types/types'

const props = defineProps<{
  projectId: string
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'toast', message: string, mode: 'success' | 'error'): void
}>()

const feedback = ref<{ message: string; mode: 'success' | 'error' } | null>(null)
function notify(message: string, mode: 'success' | 'error') {
  feedback.value = { message, mode }
  emit('toast', message, mode)
}

const tags = ref<TagResponse[]>([])
const isLoading = ref(true)
const isCreating = ref(false)
const isDeleting = ref<string | null>(null)

const newTag = ref<{
  name: string
  category: TagCategory
  scope: TagScope
}>({
  name: '',
  category: 'CONSTRAINT',
  scope: 'PROJECT_SPECIFIC',
})

const loadTags = async () => {
  try {
    isLoading.value = true
    tags.value = await fetchAllTagsForProject(props.projectId)
  } catch (error) {
    console.error('Failed to load tags:', error)
    notify('Erro ao carregar tags', 'error')
  } finally {
    isLoading.value = false
  }
}

const handleCreateTag = async () => {
  if (isCreating.value || isDeleting.value || !newTag.value.name.trim()) return

  try {
    isCreating.value = true
    const request: CreateTagRequest = {
      name: newTag.value.name.trim().toLowerCase().replace(/\s+/g, '_'),
      category: newTag.value.category,
      scope: newTag.value.scope,
      projectId: props.projectId,
    }

    await createTag(request)
    notify('Tag criada com sucesso!', 'success')

    // Reset form
    newTag.value.name = ''

    // Reload tags
    await loadTags()
  } catch (error) {
    console.error('Failed to create tag:', error)
    notify('Erro ao criar tag. Verifique se o nome já existe.', 'error')
  } finally {
    isCreating.value = false
  }
}

const handleDeleteTag = async (id: string) => {
  if (isCreating.value || isDeleting.value) return
  if (
    !confirm(
      'Tem certeza que deseja remover esta tag? Ela será removida de todos os módulos que a utilizam.',
    )
  )
    return

  try {
    isDeleting.value = id
    await deleteTag(id)
    notify('Tag removida com sucesso!', 'success')
    await loadTags()
  } catch (error) {
    console.error('Failed to delete tag:', error)
    notify('Erro ao remover tag', 'error')
  } finally {
    isDeleting.value = null
  }
}

onMounted(() => {
  loadTags()
})
</script>
