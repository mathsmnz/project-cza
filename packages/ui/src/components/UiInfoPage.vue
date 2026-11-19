<script setup lang="ts">
defineProps<{ title: string; eyebrow?: string }>();
</script>
<template>
  <section class="cza-info-page">
    <p v-if="eyebrow" class="cza-eyebrow">{{ eyebrow }}</p>
    <h1 class="cza-page-heading">{{ title }}</h1>
    <div class="cza-card cza-info-content"><slot /></div>
  </section>
</template>
