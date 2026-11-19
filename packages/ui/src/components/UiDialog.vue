<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useId } from "vue";
import UiButton from "./UiButton.vue";
defineOptions({ inheritAttrs: false });
const props = defineProps<{
  title: string;
  busy?: boolean;
  size?: "wide" | "viewer";
}>();
const emit = defineEmits<{ close: [] }>();
const dialog = ref<HTMLDialogElement | null>(null);
const heading = ref<HTMLElement | null>(null);
const titleId = useId();
let opener: HTMLElement | null = null;

function requestClose() {
  if (!props.busy) emit("close");
}

onMounted(() => {
  opener =
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
  dialog.value?.showModal();
  heading.value?.focus();
});
onBeforeUnmount(() => {
  dialog.value?.close();
  if (opener?.isConnected) opener.focus();
});
</script>

<template>
  <Teleport to="body">
    <dialog
      v-bind="$attrs"
      ref="dialog"
      class="cza-dialog"
      :class="size ? `cza-dialog--${size}` : undefined"
      :aria-labelledby="titleId"
      :aria-busy="busy || undefined"
      @cancel.prevent="requestClose"
    >
      <header class="cza-dialog-header">
        <h2 :id="titleId" ref="heading" tabindex="-1">{{ title }}</h2>
        <UiButton
          variant="quiet"
          :disabled="busy"
          aria-label="Fechar diálogo"
          @click="requestClose"
          >✕</UiButton
        >
      </header>
      <slot />
    </dialog>
  </Teleport>
</template>
