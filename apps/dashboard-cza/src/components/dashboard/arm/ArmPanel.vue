<script setup lang="ts">
import { UiButton, UiFeedback } from '@cza/ui'

import { computed, ref } from 'vue'
import { armDatasetSummary, armRules, type ArmRuleCategory } from '@/data/armDemoRules'

const activeCategory = ref<ArmRuleCategory>('finalSelection')

const filteredRules = computed(() =>
  armRules
    .filter((rule) => rule.category === activeCategory.value)
    .sort((a, b) => b.lift - a.lift || b.confidence - a.confidence || b.support - a.support),
)

const strongestRule = computed(() => filteredRules.value[0] ?? null)

const categoryLabel = computed(() =>
  activeCategory.value === 'finalSelection'
    ? 'Escolhas finais/prosseguidas'
    : 'Escolhas abandonadas/rejeitadas',
)

const transactionCount = computed(() =>
  activeCategory.value === 'finalSelection'
    ? armDatasetSummary.finalSelectionTransactions
    : armDatasetSummary.abandonedSelectionTransactions,
)

const formatPercent = (value: number): string => `${(value * 100).toFixed(1)}%`

const formatItems = (items: string[]): string => items.join(', ')
</script>

<template>
  <div class="space-y-6">
    <section class="cza-card overflow-hidden">
      <div class="p-5 border-b border-gray-200 bg-gray-50">
        <p class="text-xs font-semibold uppercase tracking-[0.25em] text-gray-500">
          Association Rule Mining
        </p>
        <h2 class="mt-2 text-2xl font-semibold uppercase text-black">
          Simulação ARM sobre telemetria CZA+
        </h2>
        <p class="mt-2 text-sm text-gray-700 max-w-4xl">
          Visualização demonstrativa baseada no recorte fornecido: sessões validadas filtradas por
          data/hora. Esta aba não executa mineração em tempo real; ela apresenta regras já mineradas
          como artefato analítico.
        </p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-4 gap-[2px] bg-black">
        <div class="bg-white p-5">
          <p class="text-xs font-semibold tracking-wide text-gray-500">Sessões carregadas</p>
          <p class="text-4xl font-semibold text-black">{{ armDatasetSummary.loadedSessions }}</p>
        </div>
        <div class="bg-white p-5">
          <p class="text-xs font-semibold tracking-wide text-gray-500">Validadas</p>
          <p class="text-4xl font-semibold text-black">{{ armDatasetSummary.validatedSessions }}</p>
        </div>
        <div class="bg-white p-5">
          <p class="text-xs font-semibold tracking-wide text-gray-500">Após filtro temporal</p>
          <p class="text-4xl font-semibold text-black">{{ armDatasetSummary.filteredSessions }}</p>
        </div>
        <div class="bg-white p-5">
          <p class="text-xs font-semibold tracking-wide text-gray-500">Transações atuais</p>
          <p class="text-4xl font-semibold text-black">{{ transactionCount }}</p>
        </div>
      </div>

      <div class="p-4 bg-white border-t border-gray-200">
        <p class="text-sm text-gray-700">
          <strong class="uppercase text-xs tracking-wider text-gray-500">Filtro aplicado:</strong>
          {{ armDatasetSummary.filterDescription }}
        </p>
      </div>
    </section>

    <section class="grid grid-cols-1 xl:grid-cols-[320px_1fr] gap-6">
      <aside class="space-y-4">
        <div class="cza-card p-4">
          <h3 class="text-lg font-semibold uppercase text-black">Itemset</h3>
          <p class="mt-1 text-sm text-gray-600">
            Alterne entre padrões de preferência e padrões de rejeição.
          </p>

          <div class="mt-4 space-y-2">
            <UiButton
              :variant="activeCategory === 'finalSelection' ? 'primary' : 'secondary'"
              class="w-full flex-col"
              :aria-pressed="activeCategory === 'finalSelection'"
              @click="activeCategory = 'finalSelection'"
            >
              Final Selection
              <span class="block text-xs font-medium normal-case opacity-80"
                >o que se escolhe junto</span
              >
            </UiButton>
            <UiButton
              :variant="activeCategory === 'abandonedSelections' ? 'primary' : 'secondary'"
              class="w-full flex-col"
              :aria-pressed="activeCategory === 'abandonedSelections'"
              @click="activeCategory = 'abandonedSelections'"
            >
              Abandoned Selections
              <span class="block text-xs font-medium normal-case opacity-80"
                >o que se rejeita junto</span
              >
            </UiButton>
          </div>
        </div>

        <div v-if="strongestRule" class="bg-green-50 border border-gray-300 p-4">
          <p class="text-xs font-semibold tracking-wide text-green-700">Regra mais forte</p>
          <p class="mt-2 text-xl font-semibold text-black">
            {{ formatItems(strongestRule.antecedents) }}
            <span class="text-green-700">→</span>
            {{ formatItems(strongestRule.consequents) }}
          </p>
          <div class="mt-4 grid grid-cols-3 gap-2 text-center">
            <div class="bg-white border border-green-300 p-2">
              <p class="text-[10px] uppercase font-semibold text-gray-500">Support</p>
              <p class="font-semibold">{{ formatPercent(strongestRule.support) }}</p>
            </div>
            <div class="bg-white border border-green-300 p-2">
              <p class="text-[10px] uppercase font-semibold text-gray-500">Confidence</p>
              <p class="font-semibold">{{ formatPercent(strongestRule.confidence) }}</p>
            </div>
            <div class="bg-white border border-green-300 p-2">
              <p class="text-[10px] uppercase font-semibold text-gray-500">Lift</p>
              <p class="font-semibold">{{ strongestRule.lift.toFixed(2) }}</p>
            </div>
          </div>
          <p class="mt-3 text-sm text-gray-700">{{ strongestRule.interpretation }}</p>
        </div>
      </aside>

      <section class="cza-card overflow-hidden">
        <div
          class="p-4 border-b border-gray-200 bg-gray-50 flex flex-col md:flex-row md:items-center md:justify-between gap-2"
        >
          <div>
            <h3 class="text-lg font-semibold uppercase text-black">{{ categoryLabel }}</h3>
            <p class="text-sm text-gray-600">
              {{ filteredRules.length }} regras demonstrativas ordenadas por lift.
            </p>
          </div>
          <div class="text-xs font-mono bg-white border border-black px-3 py-2">
            support · confidence · lift
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="min-w-full text-sm">
            <thead class="bg-black text-white">
              <tr>
                <th class="text-left px-4 py-3 tracking-wide">Antecedente</th>
                <th class="text-left px-4 py-3 tracking-wide">Consequente</th>
                <th class="text-right px-4 py-3 tracking-wide">Support</th>
                <th class="text-right px-4 py-3 tracking-wide">Confidence</th>
                <th class="text-right px-4 py-3 tracking-wide">Lift</th>
                <th class="text-left px-4 py-3 tracking-wide">Leitura</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="rule in filteredRules"
                :key="`${rule.category}-${rule.antecedents.join('|')}-${rule.consequents.join('|')}`"
                class="border-b border-gray-200 hover:bg-gray-50"
              >
                <td class="px-4 py-3 font-mono font-semibold text-black">
                  {{ formatItems(rule.antecedents) }}
                </td>
                <td class="px-4 py-3 font-mono font-semibold text-black">
                  {{ formatItems(rule.consequents) }}
                </td>
                <td class="px-4 py-3 text-right">{{ formatPercent(rule.support) }}</td>
                <td class="px-4 py-3 text-right">{{ formatPercent(rule.confidence) }}</td>
                <td
                  class="px-4 py-3 text-right font-semibold"
                  :class="rule.lift >= 3 ? 'text-green-700' : 'text-black'"
                >
                  {{ rule.lift.toFixed(2) }}
                </td>
                <td class="px-4 py-3 text-gray-700 min-w-80">{{ rule.interpretation }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </section>

    <section class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div class="cza-card p-5">
        <h3 class="text-lg font-semibold uppercase text-black">Como ler</h3>
        <ul class="mt-3 space-y-2 text-sm text-gray-700">
          <li>
            <strong>Support</strong>: fração das transações em que antecedente e consequente
            aparecem juntos.
          </li>
          <li>
            <strong>Confidence</strong>: probabilidade do consequente aparecer quando o antecedente
            aparece.
          </li>
          <li>
            <strong>Lift</strong>: força da associação acima do acaso; valores acima de 1 indicam
            associação positiva.
          </li>
        </ul>
      </div>

      <div class="cza-card p-5">
        <h3 class="text-lg font-semibold uppercase text-black">Uso no CZA+</h3>
        <p class="mt-3 text-sm text-gray-700">
          Estes padrões podem alimentar análises posteriores: sugerir combinações recorrentes,
          identificar clusters de rejeição, revisar constraints problemáticas e orientar melhorias
          no KBRS. Nesta PoC, a aba é apenas uma visualização simulada dos resultados minerados.
        </p>
      </div>
    </section>
  </div>
</template>
