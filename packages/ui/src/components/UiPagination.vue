<script setup lang="ts">
import UiButton from "./UiButton.vue";
defineProps<{
  page: number;
  totalPages: number;
  count: number;
  busy?: boolean;
}>();
defineEmits<{ change: [page: number] }>();
</script>

<template>
  <div class="cza-pagination">
    <p role="status">
      {{ count }} nesta página · Página {{ page + 1 }} de
      {{ Math.max(1, totalPages) }}
    </p>
    <nav aria-label="Paginação" class="cza-actions">
      <UiButton :disabled="busy || page <= 0" @click="$emit('change', page - 1)"
        >Anterior</UiButton
      >
      <UiButton
        :disabled="busy || page + 1 >= totalPages"
        @click="$emit('change', page + 1)"
        >Próxima</UiButton
      >
    </nav>
  </div>
</template>
