<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { targetFromSpaceRegion, type CameraTarget } from '../camera/views'
import type { SpaceExplorer } from './explorer'
import type { SpaceRegion } from './contract'
import type { SpaceMode } from './context'

const props = defineProps<{
  explorer: SpaceExplorer
  plans: readonly { id: string; name: string }[]
  levelId: string
  inPlan: boolean
  disabled: boolean
  architect?: boolean
  globalXray?: boolean
  theme?: string
  measuring?: boolean
  canGoBack: boolean
  changePlan: (id: string) => Promise<void>
  focus: (target: CameraTarget) => Promise<void>
  back: () => Promise<void>
}>()
const { explorer } = props
const available = ref(explorer.available.value)
const result = shallowRef(explorer.state.value)
const expanded = ref(false)
const moving = ref(false)
const failed = ref(false)
const chosen = ref('')
const mode = ref<SpaceMode>()
const remembered = ref('')
const plan = computed(
  () =>
    props.plans.find((p) => p.id === (props.levelId || remembered.value)) ??
    props.plans[0],
)
const rooms = computed(() => result.value.regions)
const room = computed(() => rooms.value.find((r) => r.id === chosen.value))
const view = computed(() =>
  room.value?.views.find((v) => v.kind === 'interior'),
)
const number = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
const shapeBox = computed(() => {
  const points = rooms.value.flatMap((r) =>
    r.footprints.flatMap((f) => f.outer),
  )
  if (!points.length) return
  const x = points.map((p) => p[0]),
    z = points.map((p) => p[1])
  return [
    Math.min(...x) - 0.1,
    Math.min(...z) - 0.1,
    Math.max(...x) - Math.min(...x) + 0.2,
    Math.max(...z) - Math.min(...z) + 0.2,
  ].join(' ')
})
const neighbors = computed(() =>
  room.value?.links.map((link) => ({
    ...link,
    destination:
      link.kind === 'internal'
        ? rooms.value.find((r) => r.id === link.to)
        : undefined,
  })),
)
const name = (r: SpaceRegion) => r.name || r.id
const history: { planId: string; selected: string; context?: SpaceMode }[] = []
const stopState = explorer.state.subscribe((value) => {
  result.value = value
  mode.value = undefined
  chosen.value = value.regions[0]?.id ?? ''
  failed.value = false
  history.length = 0
})
const stopAvailable = explorer.available.subscribe((value) => {
  available.value = value
  if (!value) remembered.value = ''
})
watch(
  () => props.levelId,
  (id) => {
    if (id) remembered.value = id
  },
  { immediate: true },
)
watch(
  () => props.canGoBack,
  (can) => {
    if (!can) history.length = 0
  },
)
function refresh() {
  if (expanded.value && available.value && plan.value)
    void explorer.open(plan.value.id)
  else explorer.close()
}
watch([expanded, available, () => plan.value?.id], refresh)
watch([room, () => props.inPlan, () => props.disabled], () => {
  explorer.mark(props.inPlan && !props.disabled ? room.value?.id : undefined)
})
watch(
  [
    mode,
    room,
    () => props.inPlan,
    () => props.disabled,
    () => props.theme,
    () => props.globalXray,
    () => props.measuring,
  ],
  () => {
    if (
      props.inPlan ||
      props.globalXray ||
      props.measuring ||
      !room.value?.footprints.length
    )
      mode.value = undefined
    explorer.context(room.value?.id, props.disabled ? undefined : mode.value)
  },
)
onBeforeUnmount(() => {
  stopAvailable()
  stopState()
  explorer.close()
})

async function navigate(
  action: 'overview' | 'interior' | 'back' | 'plan',
  destination = room.value,
) {
  if (moving.value || props.disabled || !plan.value) return
  const original = result.value
  moving.value = true
  failed.value = false
  const previous = {
    planId: props.inPlan ? plan.value.id : '',
    selected: chosen.value,
    context: mode.value,
  }
  try {
    if (action === 'plan') {
      await props.changePlan(previous.planId ? '' : plan.value.id)
    } else if (action === 'back') {
      const entry = history.pop()
      await props.back()
      if (result.value !== original || !entry) return
      chosen.value = entry.selected
      mode.value = entry.context
      if (entry.planId) await props.changePlan(entry.planId)
    } else if (destination) {
      if (previous.planId) await props.changePlan('')
      if (result.value !== original) return
      await props.focus(targetFromSpaceRegion(destination, action))
      if (result.value !== original) return
      history.push(previous)
      if (history.length > 16) history.shift()
      chosen.value = destination.id
    }
  } catch {
    failed.value = true
  } finally {
    moving.value = false
  }
}
function follow(destination: SpaceRegion) {
  if (destination.views.some((v) => v.kind === 'interior'))
    void navigate('interior', destination)
  else chosen.value = destination.id
}
</script>

<template>
  <section v-if="available && plan" class="spaces">
    <button
      type="button"
      class="expand"
      :aria-expanded="expanded"
      :disabled="disabled || moving"
      @click="expanded = !expanded"
    >
      Ambientes <span aria-hidden="true">{{ expanded ? '−' : '+' }}</span>
    </button>
    <fieldset v-if="expanded" :disabled="disabled || moving">
      <legend>{{ plan.name }}</legend>
      <div aria-live="polite">
        <p v-if="result.status === 'loading'">Identificando ambientes…</p>
        <p v-else-if="result.status === 'empty'">
          Nenhum ambiente identificado neste nível.
        </p>
        <p v-else-if="result.status === 'partial'">Identificação parcial</p>
        <template v-else-if="result.status === 'error'">
          <p>
            Não foi possível identificar os ambientes. A navegação 3D continua
            disponível.
          </p>
          <button type="button" @click="refresh">Tentar novamente</button>
        </template>
        <p v-for="warning in result.warnings" :key="warning">{{ warning }}</p>
        <p v-if="failed">Não foi possível alterar a vista.</p>
      </div>
      <svg
        v-if="shapeBox"
        :viewBox="shapeBox"
        aria-label="Planta dos ambientes"
      >
        <g
          v-for="r in rooms"
          :key="r.id"
          :class="{ active: r.id === chosen }"
          @click="chosen = r.id"
        >
          <title>{{ name(r) }}</title>
          <path
            v-for="(f, i) in r.footprints"
            :key="i"
            fill-rule="evenodd"
            :d="
              [f.outer, ...f.holes]
                .map((ring) => 'M' + ring.join('L') + 'Z')
                .join('')
            "
          />
        </g>
        <template v-if="view">
          <line
            :x1="view.eye[0]"
            :y1="view.eye[2]"
            :x2="view.target[0]"
            :y2="view.target[2]"
          />
          <circle :cx="view.eye[0]" :cy="view.eye[2]" r=".11">
            <title>Posição da vista interna</title>
          </circle>
        </template>
      </svg>
      <button
        type="button"
        v-for="r in rooms"
        :key="r.id"
        class="room"
        :aria-pressed="chosen === r.id"
        @click="chosen = r.id"
      >
        {{ name(r) }}
        <span v-if="r.area"
          >{{ r.area.source === 'estimated' ? '≈ ' : ''
          }}{{ number.format(r.area.m2) }} m²</span
        >
      </button>
      <template v-if="room">
        <p v-if="architect">
          {{
            room.source === 'ifc'
              ? 'Declarado no IFC'
              : room.source === 'manual'
                ? 'Manual'
                : 'Inferido'
          }}
          · {{ room.id }}
        </p>
        <details v-if="architect">
          <summary>Referências IFC</summary>
          <p>Paredes · {{ room.elements.walls.join(', ') || '—' }}</p>
          <p>Portas · {{ room.elements.doors.join(', ') || '—' }}</p>
          <p>Janelas · {{ room.elements.windows.join(', ') || '—' }}</p>
        </details>
        <p v-for="warning in room.warnings" :key="warning">{{ warning }}</p>
        <div class="actions">
          <button
            v-if="room.footprints.length"
            type="button"
            @click="navigate('plan')"
          >
            {{ inPlan ? 'Ver em 3D' : 'Ver planta' }}
          </button>
          <button
            v-if="room.footprints.length"
            type="button"
            @click="navigate('overview')"
          >
            Enquadrar
          </button>
          <button
            v-if="view"
            type="button"
            class="enter"
            @click="navigate('interior')"
          >
            Entrar
          </button>
          <button
            v-if="canGoBack && !inPlan"
            type="button"
            @click="navigate('back')"
          >
            Voltar
          </button>
        </div>
        <div
          v-if="room.footprints.length && !inPlan && !globalXray && !measuring"
          class="actions"
        >
          <button
            type="button"
            :aria-pressed="mode === 'isolate'"
            @click="mode = mode === 'isolate' ? undefined : 'isolate'"
          >
            {{ mode === 'isolate' ? 'Mostrar entorno' : 'Isolar' }}
          </button>
          <button
            type="button"
            :aria-pressed="mode === 'xray'"
            @click="mode = mode === 'xray' ? undefined : 'xray'"
          >
            {{ mode === 'xray' ? 'Restaurar entorno' : 'Raio X do entorno' }}
          </button>
        </div>
        <template v-if="neighbors?.length">
          <strong>Portas</strong>
          <template v-for="link in neighbors" :key="link.doorId">
            <button
              v-if="link.destination"
              type="button"
              @click="follow(link.destination)"
            >
              → {{ name(link.destination)
              }}<span v-if="architect"> · #{{ link.doorId }}</span>
            </button>
            <p v-else>
              #{{ link.doorId }} ·
              {{ link.kind === 'external' ? 'Exterior' : 'Ligação incerta' }}
            </p>
          </template>
        </template>
      </template>
    </fieldset>
  </section>
</template>

<style scoped>
.spaces {
  color: #182f39;
  font-size: 0.875rem;
  overflow-wrap: anywhere;
}
button {
  padding: 0.5rem 0.65rem;
  border: 1px solid #bacbd1;
  background: white;
  color: inherit;
  cursor: pointer;
  text-align: left;
  font: inherit;
  min-height: 2.5rem;
}
button:hover:not(:disabled),
button[aria-pressed='true'] {
  background: #e2f5f1;
  border-color: #087663;
}
button:disabled {
  opacity: 0.6;
  cursor: default;
}
.expand,
.room {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.35rem;
  width: 100%;
}
.expand {
  font-weight: 650;
}
.room span {
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
fieldset {
  display: grid;
  gap: 0.4rem;
  min-width: 0;
  padding: 0.6rem 0 0;
  margin: 0.45rem 0 0;
  border: 0;
}
legend,
strong {
  font-weight: 600;
}
p {
  font-size: 0.8rem;
  margin: 0.18rem 0;
  line-height: 1.45;
}
summary {
  cursor: pointer;
}
svg {
  width: 100%;
  height: 10rem;
  margin-bottom: 0.3rem;
}
path {
  cursor: pointer;
  fill: #bfd3db;
  stroke: white;
  stroke-width: 0.055;
}
g:hover path {
  fill: #7cb8af;
}
.active path {
  fill: #087663;
}
line,
circle {
  pointer-events: none;
  stroke: white;
  stroke-width: 0.045;
  fill: #ffba52;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  margin: 0.3rem 0;
}
.actions button {
  flex: auto;
  text-align: center;
}
.enter {
  background: #076654;
  border-color: #076654;
  color: white;
}
.enter:hover:not(:disabled) {
  color: #064b3f;
}
</style>
