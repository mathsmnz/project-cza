<script setup lang="ts">
import UiField from "./UiField.vue";
defineProps<{
  plans: readonly { id: string; name: string }[];
  modelValue: string;
  disabled?: boolean;
}>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
</script>

<template>
  <div class="cza-viewer-controls">
    <div class="cza-viewer-actions"><slot name="actions" /></div>
    <UiField
      v-slot="field"
      label="Nível"
      :hint="plans.length ? undefined : 'Nenhum nível detectado no modelo IFC.'"
    >
      <select
        :id="field.id"
        class="cza-control"
        :aria-describedby="field.describedBy"
        :value="modelValue"
        :disabled="disabled || !plans.length"
        @change="
          emit('update:modelValue', ($event.target as HTMLSelectElement).value)
        "
      >
        <option value="" disabled>Selecione um nível</option>
        <option v-for="plan in plans" :key="plan.id" :value="plan.id">
          {{ plan.name }}
        </option>
      </select>
    </UiField>
    <slot />
  </div>
</template>
