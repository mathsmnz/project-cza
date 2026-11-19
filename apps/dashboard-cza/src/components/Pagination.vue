<script setup lang="ts">
import { UiPagination } from '@cza/ui'
import type { Page } from '@/types/types'
defineProps<{ pageData: Page<unknown> }>()
defineEmits<{ 'page-change': [page: number] }>()
</script>
<template>
  <UiPagination
    class="mt-4"
    :page="pageData.number"
    :total-pages="pageData.totalPages"
    :count="pageData.numberOfElements"
    @change="$emit('page-change', $event)"
  />
</template>
