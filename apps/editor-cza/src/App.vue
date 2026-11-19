<script setup lang="ts">
import { DEMO_MODE } from '@cza/api/demo-mode'
import PublicNavBar from './components/PublicNavBar.vue'
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthWatcher } from '@/util/authWatcher'
const route = useRoute()
const isEditor = computed(() => route.name === 'editor')
onMounted(() => {
  useAuthWatcher()
})
</script>
<template>
  <div
    :class="
      isEditor
        ? 'flex flex-col h-dvh w-full min-w-0 font-montserrat'
        : 'flex flex-col h-dvh w-full font-montserrat'
    "
  >
    <header>
      <div v-if="DEMO_MODE" role="status" class="bg-amber-100 text-amber-950 text-center text-sm px-3 py-1">Modo demonstração — alterações são apagadas ao recarregar.</div>
      <PublicNavBar />
    </header>
    <main :class="isEditor ? 'overflow-hidden flex-1 min-h-0' : 'overflow-auto flex-1 min-h-0'">
      <RouterView />
    </main>
  </div>
</template>
