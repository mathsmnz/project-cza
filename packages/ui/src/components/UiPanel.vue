<script setup lang="ts">
import { useId } from "vue";
defineProps<{ title: string }>();
const titleId = useId();
</script>
<template>
  <section class="cza-editor-panel" :aria-labelledby="titleId">
    <header class="cza-editor-panel-header">
      <h2 :id="titleId">{{ title }}</h2>
    </header>
    <div class="cza-editor-panel-body"><slot /></div>
    <footer v-if="$slots.footer" class="cza-editor-panel-footer">
      <slot name="footer" />
    </footer>
  </section>
</template>
