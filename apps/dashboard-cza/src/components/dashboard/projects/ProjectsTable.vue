<script setup lang="ts">
import { UiButton, UiFeedback } from '@cza/ui'
import type { ProjectResponse } from '@/types/types.ts'
import { formatDisplayDate } from '@/util/util.ts'

const { projects } = defineProps<{ projects: ProjectResponse[]; filtered?: boolean }>()
const emit = defineEmits<{
  (e: 'edit', project: ProjectResponse): void
  (e: 'delete', project: ProjectResponse): void
}>()
</script>

<template>
  <div class="cza-table-scroll" role="region" aria-label="Lista de projetos" tabindex="0">
    <table aria-label="Projetos" class="cza-table">
      <thead class="text-xs text-gray-700 uppercase bg-gray-50 border-b border-gray-300">
        <tr>
          <th scope="col" class="py-3 px-6 font-semibold whitespace-nowrap">Projeto</th>
          <th scope="col" class="py-3 px-6 font-semibold whitespace-nowrap">Criado em</th>
          <th scope="col" class="py-3 px-6 font-semibold whitespace-nowrap">Atualizado em</th>
          <th scope="col" class="py-3 px-6 font-semibold whitespace-nowrap">Descrição</th>
          <th scope="col" class="py-3 px-6 text-right font-semibold whitespace-nowrap">Ações</th>
        </tr>
      </thead>

      <tbody v-if="projects.length">
        <tr
          v-for="project in projects"
          :key="project.id"
          class="bg-white border-b border-gray-200 last:border-b-0 hover:bg-gray-50 transition-colors"
        >
          <td class="py-4 px-6 whitespace-nowrap">
            <div class="flex flex-col gap-1">
              <span class="font-semibold text-gray-900">{{ project.name }}</span
              ><span class="text-xs font-mono text-gray-500">{{ project.id }}</span>
            </div>
          </td>
          <td class="py-4 px-6 text-gray-600 whitespace-nowrap">
            {{ formatDisplayDate(project.createdAt) }}
          </td>
          <td class="py-4 px-6 text-gray-600 whitespace-nowrap">
            {{ formatDisplayDate(project.updatedAt) }}
          </td>
          <td class="py-4 px-6 whitespace-nowrap">
            <div class="max-w-xs">
              <p class="text-gray-600 truncate" :title="project.description">
                {{ project.description || '—' }}
              </p>
            </div>
          </td>
          <td class="py-4 px-6 whitespace-nowrap">
            <div class="flex justify-end items-center gap-1">
              <!-- Edit Project -->
              <UiButton
                variant="quiet"
                @click="emit('edit', project)"
                :aria-label="`Editar ${project.name}`"
                title="Editar projeto"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  class="h-5 w-5"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                >
                  <path
                    d="M17.414 2.586a2 2 0 00-2.828 0L7 10.172V13h2.828l7.586-7.586a2 2 0 000-2.828z"
                  />
                  <path
                    fill-rule="evenodd"
                    d="M2 6a2 2 0 012-2h4a1 1 0 010 2H4v10h10v-4a1 1 0 112 0v4a2 2 0 01-2 2H4a2 2 0 01-2-2V6z"
                    clip-rule="evenodd"
                  />
                </svg>
              </UiButton>

              <!-- Delete Project -->
              <UiButton
                variant="quiet"
                @click="emit('delete', project)"
                :aria-label="`Apagar ${project.name}`"
                title="Apagar projeto"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  class="h-5 w-5"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                >
                  <path
                    fill-rule="evenodd"
                    d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z"
                    clip-rule="evenodd"
                  />
                </svg>
              </UiButton>
            </div>
          </td>
        </tr>
      </tbody>

      <tbody v-else>
        <tr>
          <td colspan="5" class="py-12 text-center text-gray-500">
            <UiFeedback
              mode="empty"
              :title="filtered ? 'Nenhum resultado nesta página' : 'Nenhum projeto encontrado'"
              :description="
                filtered
                  ? 'Revise a busca ou consulte outra página.'
                  : 'Use Novo projeto para começar.'
              "
            />
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
