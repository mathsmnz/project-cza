<script setup lang="ts">
import { useId } from "vue";
const props = defineProps<{
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
}>();
const id = useId();
function describedBy(): string | undefined {
  return (
    [props.hint ? `${id}-hint` : "", props.error ? `${id}-error` : ""]
      .filter(Boolean)
      .join(" ") || undefined
  );
}
</script>

<template>
  <div class="cza-field">
    <label :for="id" class="cza-label"
      >{{ label }}<span v-if="required" aria-hidden="true"> *</span></label
    >
    <slot
      :id="id"
      :described-by="describedBy()"
      :invalid="error ? true : undefined"
      :required="required"
    />
    <p v-if="hint" :id="`${id}-hint`" class="cza-help">{{ hint }}</p>
    <p v-if="error" :id="`${id}-error`" class="cza-field-error" role="alert">
      {{ error }}
    </p>
  </div>
</template>
