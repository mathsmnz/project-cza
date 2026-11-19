<script setup lang="ts">
import { UiInfoPage } from '@cza/ui'
</script>
<template>
  <UiInfoPage title="Sobre o Projeto">
    <div class="space-y-6 leading-relaxed">
      <img src="/casa.png" alt="Fachada de uma casa" class="w-full h-64 object-cover" />
      <p class="text-base text-gray-600 leading-relaxed">
        CZA+ é um sistema de co-design desenvolvido para democratizar a customização de projetos
        habitacionais através de tecnologia BIM.
      </p>

      <h2 class="text-2xl font-semibold">Como Funciona</h2>

      <div class="space-y-6">
        <div>
          <p class="font-semibold text-black">Seleção Intuitiva</p>
          <p class="text-base text-gray-600 leading-relaxed">
            Interface guiada permite modificações de alto nível, como "Aumentar sala/cozinha", sem
            conhecimento técnico.
          </p>
        </div>

        <div>
          <p class="font-semibold text-black">Configuração Inteligente</p>
          <p class="text-base text-gray-600 leading-relaxed">
            Motor de configuração filtra opções dinamicamente, desabilitando escolhas incompatíveis
            em tempo real.
          </p>
        </div>

        <div>
          <p class="font-semibold text-black">Feedback Visual</p>
          <p class="text-base text-gray-600 leading-relaxed">
            Planta atualizada instantaneamente oferece visualização imediata das mudanças propostas.
          </p>
        </div>

        <div>
          <p class="font-semibold text-black">Ajustes Paramétricos</p>
          <p class="text-base text-gray-600 leading-relaxed">
            Manipulação fina permite ajustar dimensões e elementos específicos para personalização
            completa.
          </p>
        </div>
      </div>

      <p class="text-sm text-gray-500">Msmenezes Dev. / GEGRADI / UFPel / 2025</p>
    </div>
  </UiInfoPage>
</template>
