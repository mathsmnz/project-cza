<script setup lang="ts">
import { useRoute } from 'vue-router'
import { computed } from 'vue'
import ActivationCard from '@/components/ActivationCard.vue'

const route = useRoute()
const token = computed(() => (typeof route.query.token === 'string' ? route.query.token : undefined))
</script>

<template>
  <activation-card :token="token" />
</template>

<style scoped></style>
