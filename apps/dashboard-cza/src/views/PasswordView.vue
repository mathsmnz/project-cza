<script setup lang="ts">
import { useRoute } from 'vue-router'
import { computed } from 'vue'
import PasswordCard from '@/components/PasswordCard.vue'

const route = useRoute()
const token = computed(() => (typeof route.query.token === 'string' ? route.query.token : undefined))
</script>

<template>
  <password-card :token="token" />
</template>

<style scoped></style>
