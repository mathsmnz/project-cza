<script setup lang="ts">
import { UiFeedback } from '@cza/ui'
defineProps<{ title: string; message: string }>()
</script>
<template>
  <UiFeedback mode="empty" :title="title" :description="message"
    ><div v-if="$slots.action" class="mt-4"><slot name="action" /></div
  ></UiFeedback>
</template>
