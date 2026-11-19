<script setup lang="ts">
defineProps<{
  image: string;
  imageAlt: string;
  title: string;
  summary: string;
  description: string;
  credit?: string;
}>();
</script>
<template>
  <section class="cza-landing">
    <div class="cza-landing-image">
      <img :src="image" :alt="imageAlt" fetchpriority="high" />
    </div>
    <div class="cza-landing-content">
      <h1>{{ title }}</h1>
      <p>{{ summary }}</p>
      <p>{{ description }}</p>
      <div><slot name="action" /></div>
      <p v-if="credit" class="cza-landing-credit">{{ credit }}</p>
    </div>
  </section>
</template>
