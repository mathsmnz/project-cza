<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from "vue";
import UiButton from "./UiButton.vue";
import UiFeedback from "./UiFeedback.vue";
const props = withDefaults(
  defineProps<{
    show: boolean;
    message: string;
    mode?: "success" | "error" | "alert";
    duration?: number;
    inline?: boolean;
  }>(),
  { mode: "success", duration: 3000 },
);
const emit = defineEmits<{ close: [] }>();
const visible = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;
let remaining = 0;
let startedAt = 0;
let hovered = false;
let focused = false;
function pause() {
  if (timer !== undefined) {
    clearTimeout(timer);
    timer = undefined;
    remaining = Math.max(0, remaining - (Date.now() - startedAt));
  }
}
function dismiss() {
  if (!visible.value) return;
  pause();
  visible.value = false;
  emit("close");
}
function resume() {
  if (
    !visible.value ||
    props.duration <= 0 ||
    hovered ||
    focused ||
    timer !== undefined
  )
    return;
  startedAt = Date.now();
  timer = setTimeout(dismiss, remaining);
}
function setHovered(value: boolean) {
  hovered = value;
  if (value) pause();
  else resume();
}
function onFocusIn() {
  focused = true;
  pause();
}
function onFocusOut(event: FocusEvent) {
  if (
    (event.currentTarget as HTMLElement).contains(
      event.relatedTarget as Node | null,
    )
  )
    return;
  focused = false;
  resume();
}
watch(
  () => [props.show, props.message, props.mode, props.duration] as const,
  () => {
    pause();
    visible.value = props.show;
    remaining = props.duration;
    if (!props.show) {
      hovered = false;
      focused = false;
    }
    resume();
  },
  { immediate: true },
);
onBeforeUnmount(pause);
</script>
<template>
  <Teleport to="body" :disabled="inline">
    <div
      v-if="visible"
      class="cza-toast"
      :class="{ 'cza-toast--inline': inline }"
      @mouseenter="setHovered(true)"
      @mouseleave="setHovered(false)"
      @focusin="onFocusIn"
      @focusout="onFocusOut"
    >
      <UiFeedback :mode="mode === 'alert' ? 'info' : mode" :title="message" />
      <UiButton
        class="cza-toast-close"
        variant="quiet"
        aria-label="Fechar notificação"
        @click="dismiss"
        >✕</UiButton
      >
    </div>
  </Teleport>
</template>
