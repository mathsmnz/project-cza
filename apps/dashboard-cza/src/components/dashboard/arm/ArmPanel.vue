<script setup lang="ts">
import { UiButton, UiFeedback } from '@cza/ui'
import { DEMO_MODE } from '@cza/api/demo-mode'
import { computed, onMounted, reactive, ref } from 'vue'
import { createArmRun, listArmRuns, fetchProjects } from '@/api/axios'
import type { ArmRuleDto, ArmRunResponse } from '@cza/api/arm'
import type { ProjectResponse } from '@cza/api/types'
import { armDatasetSummary, armRules, type ArmRuleCategory } from '@/data/armDemoRules'

const activeCategory = ref<ArmRuleCategory>('finalSelection')
const isLoading = ref(false)
const isRunning = ref(false)
const errorMessage = ref<string | null>(null)
const currentRun = ref<ArmRunResponse | null>(null)
const pastRuns = ref<ArmRunResponse[]>([])
const projects = ref<ProjectResponse[]>([])

const params = reactive({
  projectId: '',
  fromDate: '',
  toDate: '',
  minSupport: 0.2,
  minConfidence: 0.5,
  maxRuleSize: 3,
  includeDemoOrTest: false,
})

const mapDemoRules = (): ArmRuleDto[] =>
  armRules
    .filter((r) => r.category === activeCategory.value)
    .map((r, index) => ({
      id: `demo-${activeCategory.value}-${index}`,
      category: activeCategory.value === 'finalSelection' ? 'FINAL_SELECTION' : 'ABANDONED_SELECTIONS',
      antecedents: r.antecedents,
      consequents: r.consequents,
      antecedentLabels: r.antecedents,
      consequentLabels: r.consequents,
      supportCount: Math.round(
        r.support *
          (activeCategory.value === 'finalSelection'
            ? armDatasetSummary.finalSelectionTransactions
            : armDatasetSummary.abandonedSelectionTransactions),
      ),
      transactionDenominator:
        activeCategory.value === 'finalSelection'
          ? armDatasetSummary.finalSelectionTransactions
          : armDatasetSummary.abandonedSelectionTransactions,
      support: r.support,
      confidence: r.confidence,
      lift: r.lift,
      structuralCooccurrence: false,
    }))

const activeRules = computed<ArmRuleDto[]>(() => {
  if (DEMO_MODE) return mapDemoRules()
  if (!currentRun.value) return []
  return activeCategory.value === 'finalSelection'
    ? currentRun.value.finalRules
    : currentRun.value.abandonedRules
})

const strongestRule = computed(() => activeRules.value[0] ?? null)

const summaryCounts = computed(() => {
  if (DEMO_MODE) {
    return {
      sourceSessions: armDatasetSummary.loadedSessions,
      validatedSessions: armDatasetSummary.validatedSessions,
      finalTx: armDatasetSummary.finalSelectionTransactions,
      abandonedTx: armDatasetSummary.abandonedSelectionTransactions,
    }
  }
  return {
    sourceSessions: currentRun.value?.sourceSessionCount ?? 0,
    validatedSessions: currentRun.value?.validatedSessionCount ?? 0,
    finalTx: currentRun.value?.finalTransactionCount ?? 0,
    abandonedTx: currentRun.value?.abandonedTransactionCount ?? 0,
  }
})

const transactionCount = computed(() =>
  activeCategory.value === 'finalSelection'
    ? summaryCounts.value.finalTx
    : summaryCounts.value.abandonedTx,
)

const categoryLabel = computed(() =>
  activeCategory.value === 'finalSelection'
    ? 'Escolhas finais / adoção (sessões validadas)'
    : 'Escolhas descartadas / exploradas',
)

const formatPercent = (value: number): string => `${(value * 100).toFixed(1)}%`
const formatItems = (items: string[]): string => items.join(', ')

const loadInitial = async () => {
  if (DEMO_MODE) return
  isLoading.value = true
  errorMessage.value = null
  try {
    const [projPage, runs] = await Promise.all([
      fetchProjects(0, 50).catch(() => ({ content: [] as ProjectResponse[] })),
      listArmRuns(params.projectId || undefined),
    ])
    projects.value = projPage.content ?? []
    pastRuns.value = runs
    currentRun.value = runs[0] ?? null
  } catch (err) {
    console.error('Failed to load ARM runs:', err)
    errorMessage.value = 'Não foi possível carregar o histórico de análises ARM.'
  } finally {
    isLoading.value = false
  }
}

const triggerArmRun = async () => {
  if (DEMO_MODE) return
  isRunning.value = true
  errorMessage.value = null
  try {
    const run = await createArmRun({
      projectId: params.projectId || null,
      fromDate: params.fromDate ? new Date(params.fromDate).toISOString() : null,
      toDate: params.toDate ? new Date(params.toDate).toISOString() : null,
      minSupport: params.minSupport,
      minConfidence: params.minConfidence,
      maxRuleSize: params.maxRuleSize,
      includeDemoOrTest: params.includeDemoOrTest,
    })
    currentRun.value = run
    pastRuns.value = [run, ...pastRuns.value.filter((r) => r.id !== run.id)].slice(0, 20)
  } catch (err) {
    console.error('Failed to execute ARM run:', err)
    errorMessage.value = 'Falha ao executar análise ARM. Verifique os parâmetros e permissões.'
  } finally {
    isRunning.value = false
  }
}

onMounted(() => {
  void loadInitial()
})
</script>

<template>
  <div class="space-y-6">
    <section class="cza-card overflow-hidden">
      <div class="p-5 border-b border-gray-200 bg-gray-50 flex flex-col gap-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p class="text-xs font-semibold uppercase tracking-[0.25em] text-gray-500">
              Association Rule Mining {{ DEMO_MODE ? '(Modo Demonstração)' : '(Backend Java)' }}
            </p>
            <h2 class="mt-1 text-2xl font-semibold uppercase text-black">
              Análise ARM sobre Telemetria CZA+
            </h2>
          </div>
          <UiButton
            v-if="!DEMO_MODE"
            variant="primary"
            :disabled="isRunning"
            @click="triggerArmRun"
          >
            {{ isRunning ? 'Minerando...' : 'Executar Análise ARM' }}
          </UiButton>
        </div>

        <p class="text-xs text-gray-700 max-w-4xl">
          Análise exploratória sob demanda sobre telemetria persistida. Regras marcadas como
          <strong>coocorrência estrutural</strong> refletem relações fixas do catálogo de
          combinações, e amostras pequenas devem ser interpretadas com cautela.
        </p>

        <!-- Configurable parameters -->
        <div v-if="!DEMO_MODE" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 pt-2 text-xs">
          <label class="flex flex-col gap-1">
            <span class="font-semibold text-gray-700">Projeto</span>
            <select v-model="params.projectId" class="border border-black bg-white px-2 py-1.5">
              <option value="">Todos os projetos</option>
              <option v-for="p in projects" :key="p.id" :value="p.id">{{ p.name }}</option>
            </select>
          </label>
          <label class="flex flex-col gap-1">
            <span class="font-semibold text-gray-700">Data inicial</span>
            <input v-model="params.fromDate" type="date" class="border border-black bg-white px-2 py-1.5" />
          </label>
          <label class="flex flex-col gap-1">
            <span class="font-semibold text-gray-700">Data final</span>
            <input v-model="params.toDate" type="date" class="border border-black bg-white px-2 py-1.5" />
          </label>
          <label class="flex flex-col gap-1">
            <span class="font-semibold text-gray-700">Suporte mín. (0.01–1)</span>
            <input
              v-model.number="params.minSupport"
              type="number"
              min="0.01"
              max="1"
              step="0.05"
              class="border border-black bg-white px-2 py-1.5"
            />
          </label>
          <label class="flex flex-col gap-1">
            <span class="font-semibold text-gray-700">Confiança mín. (0.01–1)</span>
            <input
              v-model.number="params.minConfidence"
              type="number"
              min="0.01"
              max="1"
              step="0.05"
              class="border border-black bg-white px-2 py-1.5"
            />
          </label>
          <label class="flex flex-col gap-1">
            <span class="font-semibold text-gray-700">Tam. máx. regra</span>
            <input
              v-model.number="params.maxRuleSize"
              type="number"
              min="2"
              max="5"
              class="border border-black bg-white px-2 py-1.5"
            />
          </label>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-4 gap-[2px] bg-black">
        <div class="bg-white p-5">
          <p class="text-xs font-semibold tracking-wide text-gray-500">Sessões elegíveis</p>
          <p class="text-4xl font-semibold text-black">{{ summaryCounts.sourceSessions }}</p>
        </div>
        <div class="bg-white p-5">
          <p class="text-xs font-semibold tracking-wide text-gray-500">Sessões validadas</p>
          <p class="text-4xl font-semibold text-black">{{ summaryCounts.validatedSessions }}</p>
        </div>
        <div class="bg-white p-5">
          <p class="text-xs font-semibold tracking-wide text-gray-500">Transações finais</p>
          <p class="text-4xl font-semibold text-black">{{ summaryCounts.finalTx }}</p>
        </div>
        <div class="bg-white p-5">
          <p class="text-xs font-semibold tracking-wide text-gray-500">Transações descartadas</p>
          <p class="text-4xl font-semibold text-black">{{ summaryCounts.abandonedTx }}</p>
        </div>
      </div>

      <div v-if="currentRun && !DEMO_MODE" class="p-3 px-5 bg-white border-t border-gray-200 text-xs text-gray-600 flex flex-wrap gap-4">
        <span><strong>Algoritmo:</strong> {{ currentRun.algorithmVersion }}</span>
        <span><strong>Contrato:</strong> {{ currentRun.contractVersion }}</span>
        <span><strong>Executado em:</strong> {{ new Date(currentRun.createdAt).toLocaleString('pt-BR') }}</span>
      </div>
    </section>

    <UiFeedback
      v-if="errorMessage"
      mode="error"
      title="Erro na análise ARM"
      :description="errorMessage"
    />

    <section class="grid grid-cols-1 xl:grid-cols-[320px_1fr] gap-6">
      <aside class="space-y-4">
        <div class="cza-card p-4">
          <h3 class="text-lg font-semibold uppercase text-black">Conjunto de transações</h3>
          <div class="mt-4 space-y-2">
            <UiButton
              :variant="activeCategory === 'finalSelection' ? 'primary' : 'secondary'"
              class="w-full flex-col"
              :aria-pressed="activeCategory === 'finalSelection'"
              @click="activeCategory = 'finalSelection'"
            >
              Final Selection
              <span class="block text-xs font-medium normal-case opacity-80">
                adoção em sessões validadas ({{ summaryCounts.finalTx }})
              </span>
            </UiButton>
            <UiButton
              :variant="activeCategory === 'abandonedSelections' ? 'primary' : 'secondary'"
              class="w-full flex-col"
              :aria-pressed="activeCategory === 'abandonedSelections'"
              @click="activeCategory = 'abandonedSelections'"
            >
              Abandoned Selections
              <span class="block text-xs font-medium normal-case opacity-80">
                escolhas exploradas e descartadas ({{ summaryCounts.abandonedTx }})
              </span>
            </UiButton>
          </div>
        </div>

        <div v-if="strongestRule" class="bg-green-50 border border-gray-300 p-4">
          <p class="text-xs font-semibold tracking-wide text-green-700">Regra mais forte</p>
          <p class="mt-2 text-lg font-semibold text-black">
            {{ formatItems(strongestRule.antecedentLabels) }}
            <span class="text-green-700">→</span>
            {{ formatItems(strongestRule.consequentLabels) }}
          </p>
          <div class="mt-4 grid grid-cols-3 gap-2 text-center">
            <div class="bg-white border border-green-300 p-2">
              <p class="text-[10px] uppercase font-semibold text-gray-500">Support</p>
              <p class="font-semibold">{{ formatPercent(strongestRule.support) }}</p>
              <p class="text-[10px] text-gray-500">
                {{ strongestRule.supportCount }}/{{ strongestRule.transactionDenominator }}
              </p>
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
        </div>
      </aside>

      <section class="cza-card overflow-hidden">
        <div class="p-4 border-b border-gray-200 bg-gray-50 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="text-lg font-semibold uppercase text-black">{{ categoryLabel }}</h3>
            <p class="text-xs text-gray-600">
              {{ activeRules.length }} regra(s) · denominador: {{ transactionCount }} transação(ões)
            </p>
          </div>
        </div>

        <div v-if="isLoading || isRunning" class="p-6">
          <UiFeedback mode="loading" title="Processando análise ARM..." />
        </div>

        <div v-else-if="!DEMO_MODE && !currentRun" class="p-6">
          <UiFeedback
            mode="empty"
            title="Nenhuma análise executada ainda"
            description="Configure o escopo e os limiares acima e clique em 'Executar Análise ARM' para minerar a telemetria persistida."
          />
        </div>

        <div v-else-if="activeRules.length === 0" class="p-6">
          <UiFeedback
            mode="empty"
            title="Nenhuma regra qualificada"
            description="Nenhuma regra atingiu os limiares de suporte/confiança para esta categoria e recorte."
          />
        </div>

        <div v-else class="overflow-x-auto">
          <table class="min-w-full divide-y divide-gray-200 text-sm">
            <thead class="bg-gray-50 text-xs uppercase text-gray-600">
              <tr>
                <th class="px-4 py-3 text-left">Regra (Antecedente → Consequente)</th>
                <th class="px-4 py-3 text-right">Support</th>
                <th class="px-4 py-3 text-right">Confidence</th>
                <th class="px-4 py-3 text-right">Lift</th>
                <th class="px-4 py-3 text-left">Tipo</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-200 bg-white">
              <tr v-for="rule in activeRules" :key="rule.id">
                <td class="px-4 py-3 font-medium text-gray-900">
                  {{ formatItems(rule.antecedentLabels) }}
                  <span class="text-gray-500 mx-1">→</span>
                  {{ formatItems(rule.consequentLabels) }}
                </td>
                <td class="px-4 py-3 text-right whitespace-nowrap">
                  {{ formatPercent(rule.support) }}
                  <span class="text-xs text-gray-500">
                    ({{ rule.supportCount }}/{{ rule.transactionDenominator }})
                  </span>
                </td>
                <td class="px-4 py-3 text-right whitespace-nowrap">
                  {{ formatPercent(rule.confidence) }}
                </td>
                <td class="px-4 py-3 text-right font-semibold whitespace-nowrap">
                  {{ rule.lift.toFixed(2) }}
                </td>
                <td class="px-4 py-3 whitespace-nowrap text-xs">
                  <span
                    class="px-2 py-0.5 border"
                    :class="
                      rule.structuralCooccurrence
                        ? 'bg-amber-50 border-amber-400 text-amber-900'
                        : 'bg-emerald-50 border-emerald-400 text-emerald-900'
                    "
                  >
                    {{ rule.structuralCooccurrence ? 'Estrutural' : 'Comportamental' }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </section>
  </div>
</template>
