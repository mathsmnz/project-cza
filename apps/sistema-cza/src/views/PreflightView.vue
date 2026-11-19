<script setup lang="ts">
import { UiButton, UiFeedback } from '@cza/ui'
import ProjectSelector from '@/components/ProjectSelector.vue'
import { useProjectsStore } from '@/stores/projects'
import { storeToRefs } from 'pinia'
const projectStore = useProjectsStore()
const { projects, currentProject, currentProjectCustomization } = storeToRefs(projectStore)
</script>
<template>
  <section class="cza-landing">
    <div class="cza-landing-image"><img src="/casa.png" alt="Fachada de uma casa" /></div>
    <div class="cza-landing-content">
      <p class="cza-eyebrow">Você está editando:</p>
      <template v-if="projects.length">
        <div class="preflight-project-selector">
          <ProjectSelector prominent :confirm-change="false" />
        </div>
        <p>{{ currentProject?.description || 'Selecione um projeto para começar.' }}</p>
        <div>
          <RouterLink
            v-if="currentProjectCustomization"
            to="/options"
            class="cza-button cza-button--primary"
            >Avançar</RouterLink
          >
          <UiButton v-else disabled>Avançar</UiButton>
        </div>
        <UiFeedback
          v-if="currentProject && !currentProjectCustomization"
          mode="info"
          title="Customização indisponível"
          description="Este projeto ainda não possui opções de customização disponíveis."
        />
      </template>
      <UiFeedback
        v-else
        mode="empty"
        title="Sem projetos disponíveis"
        description="Fale com um administrador para obter acesso a um projeto."
      />
    </div>
  </section>
</template>
