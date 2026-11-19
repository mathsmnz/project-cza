<script setup lang="ts">
withDefaults(
  defineProps<{
    variant?: "primary" | "secondary" | "quiet" | "danger";
    type?: "button" | "submit" | "reset";
    busy?: boolean;
    disabled?: boolean;
  }>(),
  { variant: "secondary", type: "button", busy: false, disabled: false },
);
</script>

<template>
  <button
    :type="type"
    class="cza-button"
    :class="`cza-button--${variant}`"
    :disabled="disabled || busy"
    :aria-busy="busy || undefined"
  >
    <span v-if="busy" class="cza-spinner" aria-hidden="true" />
    <slot />
  </button>
</template>
