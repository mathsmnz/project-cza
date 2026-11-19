<script setup lang="ts">
import UiFeedback from "./UiFeedback.vue";
defineProps<{ loading?: boolean }>();
</script>

<template>
  <div class="cza-viewer-layout">
    <section
      class="cza-viewer-viewport"
      aria-label="Modelo 3D"
      :aria-busy="loading || undefined"
    >
      <slot name="viewport" />
      <div v-if="loading" class="cza-viewer-loading">
        <UiFeedback mode="loading" title="Carregando ambiente 3D…" />
      </div>
    </section>
    <aside class="cza-viewer-sidebar" aria-label="Controles do visualizador">
      <slot name="controls" />
    </aside>
  </div>
</template>
