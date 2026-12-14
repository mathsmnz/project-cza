<script setup lang="ts">
import { DEMO_MODE } from '@cza/api/demo-mode'
import { useAuthWatcher } from '@/util/authWatcher.ts'
import JourneyNavBar from '@/components/navigation/JourneyNavBar.vue'
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
const route = useRoute()
const isEditor = computed(() => route.name === 'editor')

onMounted(() => {
  useAuthWatcher()
})
</script>

<template>
  <div
    class="grid grid-rows-[auto_minmax(0,1fr)] h-dvh w-full min-w-0 font-montserrat overflow-hidden"
  >
    <header>
      <div v-if="DEMO_MODE" role="status" class="bg-amber-100 text-amber-950 text-center text-sm px-3 py-1">Demonstração offline — o perfil e o rascunho ficam neste navegador. Os dados simulados são reiniciados ao recarregar.</div>
      <JourneyNavBar />
    </header>

    <main
      :class="
        isEditor ? 'overflow-hidden min-h-0 h-full w-full' : 'overflow-auto min-h-0 h-full w-full'
      "
    >
      <RouterView />
    </main>
  </div>
</template>

<style scoped></style>
