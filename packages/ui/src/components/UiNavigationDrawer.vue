<script setup lang="ts">
import { onMounted, onBeforeUnmount } from "vue";
import UiDialog from "./UiDialog.vue";
const props = withDefaults(defineProps<{ title?: string; desktopMinWidth?: number }>(), {
  title: "Navegação", desktopMinWidth: 768,
});
const emit = defineEmits<{ close: [] }>();
let media: MediaQueryList | undefined;
function closeOnDesktop() {
  if (media?.matches) emit("close");
}
onMounted(() => {
  media = window.matchMedia(`(min-width: ${props.desktopMinWidth}px)`);
  media.addEventListener("change", closeOnDesktop);
  closeOnDesktop();
});
onBeforeUnmount(() => media?.removeEventListener("change", closeOnDesktop));
</script>
<template>
  <UiDialog :title="title" class="cza-navigation-drawer" @close="emit('close')">
    <slot />
  </UiDialog>
</template>
