<script setup lang="ts">
import type { DimensionOverlay } from '@cza/ifc/dimensions'

defineProps<{ overlay: DimensionOverlay }>()
const meters = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
</script>

<template>
  <svg class="dimension-overlay" aria-hidden="true">
    <g v-for="dimension in overlay.dimensions" :key="dimension.axis" :data-axis="dimension.axis">
      <line :x1="dimension.start.x" :y1="dimension.start.y" :x2="dimension.end.x" :y2="dimension.end.y" />
      <g v-for="[vertex, tick] in [[dimension.first, dimension.start], [dimension.second, dimension.end]] as const" :key="`${vertex.x},${vertex.y}`">
        <line class="guide" :x1="vertex.x" :y1="vertex.y" :x2="tick.x" :y2="tick.y" />
        <line :x1="tick.x - dimension.nx * 4" :y1="tick.y - dimension.ny * 4" :x2="tick.x + dimension.nx * 4" :y2="tick.y + dimension.ny * 4" />
        <circle :cx="vertex.x" :cy="vertex.y" r="3" />
      </g>
      <text :x="dimension.label.x" :y="dimension.label.y">
        {{ dimension.axis.toUpperCase() }} · {{ dimension.approximate ? '≈ ' : '' }}{{ meters.format(dimension.value) }} m
      </text>
    </g>
    <g class="ruler">
      <line v-if="overlay.endpoints.length === 2"
        :x1="overlay.endpoints[0]?.x" :y1="overlay.endpoints[0]?.y"
        :x2="overlay.endpoints[1]?.x" :y2="overlay.endpoints[1]?.y" />
      <circle v-for="(point, index) in overlay.endpoints" :key="index" :cx="point.x" :cy="point.y" r="4" />
      <text v-if="overlay.distance?.label" :x="overlay.distance.label.x" :y="overlay.distance.label.y - 14">
        {{ meters.format(overlay.distance.value) }} m
      </text>
      <rect v-if="overlay.snap" :x="overlay.snap.x - 4" :y="overlay.snap.y - 4" width="8" height="8"
        :transform="`rotate(45 ${overlay.snap.x} ${overlay.snap.y})`" />
    </g>
  </svg>
</template>

<style scoped>
.dimension-overlay { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
[data-axis='x'] { --ink: #b52e3d; }
[data-axis='y'] { --ink: #207441; }
[data-axis='z'] { --ink: #245dbb; }
.ruler { --ink: #15745c; }
line { stroke: var(--ink); stroke-width: 1.6; stroke-linecap: round; }
.guide { stroke-width: 1; stroke-dasharray: 3 3; }
circle, rect { fill: var(--ink); stroke: white; stroke-width: 1.1; }
text { fill: var(--ink); font: 650 12px system-ui, sans-serif; paint-order: stroke fill; stroke: white; stroke-width: 5; stroke-linejoin: round; dominant-baseline: middle; text-anchor: middle; }
</style>
