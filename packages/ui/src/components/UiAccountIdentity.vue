<script setup lang="ts">
defineProps<{ name: string; image?: string }>();
</script>
<template>
  <span class="cza-account-identity">
    <img v-if="image" :src="image" alt="" class="cza-account-avatar" />
    <span v-else class="cza-account-avatar" aria-hidden="true">{{ name.trim().charAt(0).toUpperCase() || '?' }}</span>
    <span>{{ name }}</span>
  </span>
</template>
