<script setup lang="ts">
import { nextTick, ref } from "vue";
const props = defineProps<{
  modelValue: string;
  items: { value: string; label: string }[];
  label: string;
  panelId?: string;
}>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
const root = ref<HTMLElement | null>(null);
async function navigate(event: KeyboardEvent, index: number) {
  const length = props.items.length;
  let target = index;
  if (event.key === "ArrowRight") target = (index + 1) % length;
  else if (event.key === "ArrowLeft") target = (index - 1 + length) % length;
  else if (event.key === "Home") target = 0;
  else if (event.key === "End") target = length - 1;
  else return;
  event.preventDefault();
  const item = props.items[target];
  if (!item) return;
  emit("update:modelValue", item.value);
  await nextTick();
  root.value?.querySelectorAll<HTMLButtonElement>("button")[target]?.focus();
}
</script>
<template>
  <div ref="root" class="cza-tabs" role="tablist" :aria-label="label">
    <button
      v-for="(item, index) in items"
      :key="item.value"
      type="button"
      role="tab"
      :aria-controls="panelId"
      class="cza-tab"
      :aria-selected="item.value === modelValue"
      :tabindex="item.value === modelValue ? 0 : -1"
      @click="emit('update:modelValue', item.value)"
      @keydown="navigate($event, index)"
    >
      {{ item.label }}
    </button>
  </div>
</template>
