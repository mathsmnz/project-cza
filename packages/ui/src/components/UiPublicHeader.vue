<script setup lang="ts">
defineProps<{ legacy?: boolean }>();
</script>
<template>
  <nav
    class="cza-public-header"
    :class="{ 'cza-public-header--legacy': legacy }"
    aria-label="Navegação principal"
  >
    <div class="cza-public-header-inner">
      <div class="cza-public-header-links">
        <slot name="brand" />
        <div v-if="legacy" class="cza-legacy-header-links">
          <slot name="links" />
        </div>
        <slot v-else name="links" />
      </div>
      <div class="cza-public-header-account"><slot name="account" /></div>
    </div>
  </nav>
</template>
