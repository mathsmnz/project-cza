<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { UiButton } from '@cza/ui'

const props = defineProps<{
  current?: number | null
  measured: number | null
  visibleOnly: boolean
  busy: boolean
  base: boolean
  applied: boolean
}>()
const emit = defineEmits<{ replace: []; recalculate: [] }>()
const format = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
const confirming = ref(false)
const differs = computed(
  () =>
    props.current != null &&
    props.measured != null &&
    format.format(props.current) !== format.format(props.measured),
)
watch(
  () => [props.current, props.measured, props.visibleOnly, props.busy],
  () => {
    confirming.value = false
  },
)
</script>
<template>
  <section class="area-review" aria-label="Área do projeto" aria-live="polite">
    <strong>{{ base ? 'Área da Casa Base' : 'Área da planta' }}</strong>
    <dl>
      <div>
        <dt>Atual</dt>
        <dd>{{ current == null ? 'Sem valor' : format.format(current) + ' m²' }}</dd>
      </div>
      <div>
        <dt>{{ visibleOnly ? 'Lajes visíveis' : 'Medida no IFC' }}</dt>
        <dd>{{ measured == null ? 'Indisponível' : format.format(measured) + ' m²' }}</dd>
      </div>
    </dl>
    <p class="cza-help" v-if="measured == null">
      Não foi possível medir as lajes do térreo. A área atual foi mantida.
    </p>
    <p class="cza-help" v-else-if="applied">
      {{
        base
          ? 'Área aplicada à edição. Salve na configuração da Casa Base.'
          : 'Área aplicada à edição. Publique o projeto para gravá-la.'
      }}
    </p>
    <p class="cza-help" v-else-if="!differs">A medida do térreo coincide com a área atual.</p>
    <template v-if="differs && current != null && measured != null">
      <template v-if="confirming">
        <p>
          Substituir {{ format.format(current) }}&nbsp;m² por {{ format.format(measured) }}&nbsp;m² nesta
          edição?
        </p>
        <UiButton variant="primary" :disabled="busy" @click="emit('replace')"
          >Confirmar substituição</UiButton
        >
        <UiButton :disabled="busy" @click="confirming = false">Manter área atual</UiButton>
      </template>
      <template v-else>
        <p class="cza-help">
          A medida das lajes do térreo difere da área atual. Salvar o IFC preserva a área atual.
        </p>
        <UiButton :disabled="busy" @click="confirming = true">Substituir área</UiButton>
      </template>
    </template>
    <UiButton variant="quiet" :disabled="busy" @click="emit('recalculate')"
      >Recalcular área visível</UiButton
    >
  </section>
</template>
<style scoped>
.area-review {
  display: grid;
  gap: 0.5rem;
  padding: 0.8rem;
  background: #f4f8f8;
  border-left: 3px solid #087663;
  font-size: 0.88rem;
}
.area-review p,
.area-review dl,
.area-review dd {
  margin: 0;
}
.area-review dl {
  display: grid;
  gap: 0.3rem;
}
.area-review dl div {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.25rem;
}
.area-review dd {
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}
</style>
