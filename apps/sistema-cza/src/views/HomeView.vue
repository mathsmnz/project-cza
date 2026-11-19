<script setup lang="ts">
import { UiLanding } from '@cza/ui'
</script>
<template>
  <UiLanding
    image="/casa.png"
    image-alt="Fachada de uma casa"
    title="CZA+"
    summary="Customização em massa de projetos para habitações"
    description="Uma proposta de sistema de co-design para a edição e visualização dos arquivos IFC de projetos BIM"
    credit="Msmenezes Dev. / GEGRADI / UFPel / 2025"
    ><template #action
      ><RouterLink to="/preflight" class="cza-button cza-button--primary"
        >Começar</RouterLink
      ></template
    ></UiLanding
  >
</template>
