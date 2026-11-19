<script setup lang="ts">
withDefaults(
  defineProps<{
    title: string;
    description?: string;
    mode?: "empty" | "loading" | "error" | "success" | "info";
  }>(),
  { mode: "info" },
);
</script>

<template>
  <div
    class="cza-feedback"
    :class="`cza-feedback--${mode}`"
    :role="mode === 'error' ? 'alert' : 'status'"
    aria-atomic="true"
  >
    <span v-if="mode === 'loading'" class="cza-spinner" aria-hidden="true" />
    <div class="cza-feedback-content">
      <p class="cza-feedback-title">{{ title }}</p>
      <p v-if="description" class="cza-help">{{ description }}</p>
      <slot />
    </div>
  </div>
</template>
