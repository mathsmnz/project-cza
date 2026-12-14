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
        <div class="cza-dialog-header-actions">
          <slot name="header-actions" />
          <UiButton
            variant="quiet"
            :disabled="busy"
            aria-label="Fechar diálogo"
            title="Fechar diálogo"
            @click="requestClose"
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M3.5 3.5l13 13M16.5 3.5l-13 13" />
            </svg>
          </UiButton>
        </div>
      </header>
      <slot />
    </dialog>
  </Teleport>
</template>
