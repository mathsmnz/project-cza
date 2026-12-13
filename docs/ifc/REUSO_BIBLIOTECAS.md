# Quanto do visualizador IFC pode vir das bibliotecas?

Pesquisa de 13/12/2026 · [Plano de 26 checkpoints](../../IFC_NAVIGATION_AND_SPACES_PLAN.md) · [Estado Neon](NEON.md) · [Estado Astra](ASTRA.md) · revisão `c5b4294` com alterações locais.

**Recomendação** — manter a reconstrução de ambientes do CZA e terminar a integração atual. Avaliar a geração 3.6 do That Open em uma prova separada, primeiro pelo raio X por elemento e pelas vistas técnicas. Trocar apenas o corte horizontal tem pouco retorno nos modelos medidos.

## Resultado em números

Dos 26 checkpoints, 3 são validações. Dos **23 funcionais**, a pilha instalada oferece uma operação central pronta ou apoio específico em **13 de 23 (57%)**, a pilha moderna em **14 de 23 (61%)** e a moderna com bibliotecas correlatas em **17 de 23 (74%)**. Isso mede presença de APIs úteis. Os checkpoints têm tamanhos diferentes, portanto essas frações não estimam economia de horas nem linhas de código removíveis.

- **D** — a operação central está diretamente disponível, ainda exige integração e validação.
- **A** — há uma ferramenta específica para parte do trabalho, com comportamento relevante a cargo do CZA.
- **C** — predomina lógica própria. Vetores, triângulos, eventos e Web Workers genéricos não contam como solução específica.
- **V** — validação ou medição local. Excluída do denominador.

As colunas são cumulativas em capacidade funcional. **Atual** considera o que já está instalado. **Moderna** considera a linha 3.6 com web-ifc 0.0.81 e Three compatível. **Com extras** acrescenta bibliotecas externas. A classificação é uma avaliação de engenharia. Os ensaios executados estão delimitados na seção seguinte.

| ID | Atual | Moderna | Com extras | O que aproveitar e o que fica no CZA |
| --- | :---: | :---: | :---: | --- |
| N1.1 | V | V | V | Capturas nos dois produtos com o mesmo IFC. |
| N1.2 | C | C | A | O SVG existente cobre faces, arestas, cantos e foco. `three-viewport-gizmo` fornece o cubo, mas integração, legenda e temas próprios permanecem. |
| N1.3 | A | A | A | `camera-controls` orbita e alinha. O CZA arbitra clique, toque, trena e encaixe angular. |
| N2.1 | A | A | A | `BoundingBoxer`, `fitToSphere`, `Viewpoints` e `Viewpoint.go`. Escolha do alvo interno e histórico são do produto. |
| N2.2 | A | A | A | `OrthoPerspectiveCamera`, `Plans` na 2.x e `Views` na 3.x. Preservar zoom, corte e cotas exige coordenação. |
| N2.3 | A | A | A | Rotação e vistas salvas já têm apoio. A 3.x acrescenta `createElevations` e `createFromPlane`. Manter o giro e a semântica de fachada. |
| N3.1 | A | A | A | `ShadowedScene`, luzes, ACES, grade e materiais Three. O estilo aprovado, vidros, transição para planta e PNG continuam específicos. |
| N3.2 | A | D | D | Hoje o modo global alterna materiais. Na 3.6, `setGhostItems` e `clearGhost` fazem o efeito por item. Conferir se o pontilhado é aceitável. |
| N3.3 | C | C | C | Ler `TrueNorth`, aplicar transformações e distinguir norte de projeto, geográfico e fachada. |
| N3.4 | A | A | A | Medidas, faces e volumes têm ferramentas. Seleção de QTO, cotas locais XYZ, aproximação e lajes irregulares ficam no CZA. |
| S1.1 | A | A | A | web-ifc lê instâncias e relações. Selecionar piso utilizável, unidades e sistema de coordenadas continua necessário. |
| S1.2 | D | D | D | `SectionGenerator.createEdges` hoje. Na linha nova, `SectionMesh`, `GetSection` ou `FragmentsModel.getSection`. Comparação abaixo. |
| S1.3 | C | A | A | `SectionMesh` oferece soldagem, fechamento de lacunas e diagnóstico. Preservar a origem dos reparos e a política de ambiguidade. |
| S1.4 | C | C | C | Resolver hospedeiro, vãos duplicados, portas externas e passagens incertas exige regras IFC do projeto. |
| S1.5 | C | C | A | `polyclip-ts` opera polígonos e IFC-Lite detecta faces por eixos. Piso, exterior, furos e avisos continuam exigindo validação. |
| S1.6 | V | V | V | Comparação de variantes e tolerâncias. |
| S2.1 | A | A | A | Ler `IfcSpace` e relações. A 3.x pode importar limites de segundo nível existentes. Mesclar declarações parciais e inferência fica no CZA. |
| S2.2 | C | C | C | Contrato `SpaceRegion`, estados parciais e exemplos para os aplicativos. |
| S2.3 | C | C | C | O Worker do Fragments atende ao modelo. O cache de análise por versão, piso e parâmetros e o descarte de respostas antigas têm outro ciclo de vida. |
| S3.1 | C | C | A | `polylabel` sugere um ponto interno. Validar pé-direito, obstáculos, direção e linha de visão ainda é necessário. |
| S3.2 | C | C | C | Grafo por porta, reciprocidade, ligação externa e casos incertos. |
| S3.3 | A | A | A | `MeasurementUtils` mede sólidos e a 3.x expõe booleanas. Construir o volume de ar, obter teto válido e reconhecer incerteza são problemas distintos. |
| I1.1 | C | C | C | Lista, dados reais, área estimada, estados e sincronização entre Vue e a análise. |
| I1.2 | A | A | A | `setLookAt`, vistas e restauração. Validar a posição antes de habilitar a vista interna. |
| I1.3 | A | A | A | `Hider.isolate`, destaque e, na 3.6, transparência invertida por ID. Uma parede compartilhada pode precisar de recorte parcial. |
| I1.4 | V | V | V | Regressão visual, desempenho, memória e compatibilidade dos consumidores. |

## Dois experimentos com os 17 IFC de Farroupilha

### 1. Substituir somente a geração dos segmentos

O [ensaio reproduzível](compare-sections.mjs) lê cada arquivo com o web-ifc **0.0.66** do projeto. Usa o primeiro nível geométrico identificado e o pavimento associado às portas, como no [ensaio do pacote](../../packages/ifc/scripts/spaces/audit.mjs). Injeta outra função de seção em um bundle em memória, mantendo a reconstrução, o fechamento dos vãos, as operações planares e o grafo do CZA. Nenhuma alteração no código de produção.

| Gerador de corte | Segmentos a 1,20 m | Ambientes após análise CZA | Arquivos com assinatura igual | Mediana do corte na execução comparativa |
| --- | ---: | ---: | ---: | ---: |
| [CZA](../../packages/ifc/src/spaces/section.ts) | 6.996 | 86 | 17/17 | 0,18 ms |
| That Open 2.4.4 · `SectionGenerator` | 6.996 | 86 | 17/17 | 1,32 ms |
| web-ifc 0.0.81 · `SectionMesh` | 6.996 | 86 | 17/17 | 0,83 ms |

A assinatura compara estado da análise, áreas por ambiente arredondadas a cinco casas e IDs e tipos das portas associadas, sem depender da ordem das regiões. Não compara vértices um a um, destino dos links, avisos, volumes ou vistas. Essa concordância verifica regressão contra o CZA. A planta revisada por uma pessoa continua sendo a referência para decidir se o resultado está correto.

A medição isolada usa Node 24.12, uma passagem por arquivo com ordem alternada, paredes, pilares e aberturas. Inclui converter dados e montar as malhas e o BVH no adaptador OBC. As malhas não estavam em cache. Os tempos variam entre execuções e não medem o carregamento completo nem o desempenho de uma cena com BVH reutilizado. Ver [medição anterior no navegador](I1_ASTRA.md) para o custo de toda a consulta.

**Diferença relevante** — no triângulo com uma aresta inteira sobre o plano e o terceiro ponto acima, CZA e `SectionMesh` entregaram um segmento, OBC entregou zero. Os dois adaptadores preservam o elemento e a geometria por chamada, mas perdem o índice original do triângulo. O código atual continua simples e adequado ao Worker.

### 2. Trocar a própria detecção de ambientes

O [IFC-Lite](https://ltplus-ag.github.io/ifc-lite/guide/mutations/) disponibiliza `extractWallSegmentsForStorey` e `detectEnclosedAreas`. Executei essa rota diretamente nos mesmos pavimentos, com o parser do IFC-Lite. A base forneceu 16 eixos de 16 paredes. Mantive a área mínima padrão e variei apenas a tolerância de união dos extremos.

| Tolerância | Regiões na base | Total em 17 IFC | Arquivos com a contagem do CZA |
| --- | ---: | ---: | ---: |
| 1 cm | 0 | 0 | 0/17 |
| 5 cm, padrão | 1 | 12 | 0/17 |
| 10, 15 ou 20 cm, cada execução | 6 | 120 | 0/17 |
| CZA, faces e domínio de piso | 4 | 86 | Referência |

Um contorno fechado por eixos pode incluir áreas externas ou vazios. O teste mostra sensibilidade à tolerância. Não identifica sozinho a causa de cada diferença. A comparação de contagens não avaliou `generateSpacesFromWalls`, escrita de IFC ou correções manuais. **Não substituir a análise por esse detector sem classificação e revisão das regiões.**

### Reprodução

Na raiz do repositório, com dependências do projeto disponíveis, o primeiro comando compara apenas CZA e That Open instalado. Os demais são opcionais e instalam versões de pesquisa em diretórios separados fora do repositório.

```sh
node docs/ifc/compare-sections.mjs
npm install --prefix ../temp-ifc-research-081 --no-save --no-package-lock --ignore-scripts --no-audit --no-fund web-ifc@0.0.81
node docs/ifc/compare-sections.mjs ../temp-ifc-research-081/node_modules/web-ifc
npm install --prefix ../temp-ifc-lite-bench --no-save --no-package-lock --ignore-scripts --no-audit --no-fund @ifc-lite/create@6.3.0 @ifc-lite/parser@11.4.1
node docs/ifc/compare-sections.mjs ../temp-ifc-research-081/node_modules/web-ifc ../temp-ifc-lite-bench
```

## O que muda ao atualizar

Versões consultadas no registro npm em 13/12/2026. Compare o [manifesto do CZA](../../packages/ifc/package.json) com as declarações publicadas de [Components](https://unpkg.com/@thatopen/components@3.6.1/dist/index.d.ts), [Components Front](https://unpkg.com/@thatopen/components-front@3.6.2/dist/index.d.ts), [Fragments](https://unpkg.com/@thatopen/fragments@3.6.2/dist/index.d.ts) e [web-ifc](https://unpkg.com/web-ifc@0.0.81/web-ifc-api-node.d.ts).

| Pacote | CZA | Versão pesquisada | Oportunidade |
| --- | --- | --- | --- |
| Components / Front | 2.4.4 / 2.4.4 | 3.6.1 / 3.6.2 | `Views.createFromIfcStoreys`, `createElevations`, `SnapResolver`, resolução adaptativa, contornos e estilos. |
| Fragments | 2.4.0 | 3.6.2 | Operações assíncronas por ID local, seções, opacidade e raio X contextual. |
| web-ifc | 0.0.66 | 0.0.81 | `SectionMesh` sobre malha conhecida e `GetSection` por plano do modelo com `expressID`. Apenas a primeira API foi ensaiada. |
| Three / camera-controls | 0.160.1 / 2.7.3 | 0.187.0 / 3.1.2 | A geração 3.6 pede Three ≥ 0.182.0 e camera-controls ≥ 3.1.2. |

**Compatibilidade** — [Components 2.4.4](https://unpkg.com/@thatopen/components@2.4.4/package.json) fixa web-ifc 0.0.66 e Three ^0.160.1. [Components 3.6.1](https://unpkg.com/@thatopen/components@3.6.1/package.json) pede Fragments ~3.6.0 e web-ifc ≥ 0.0.77. Conferir também [Front 3.6.2](https://unpkg.com/@thatopen/components-front@3.6.2/package.json) e Potree. O ensaio isolado de 0.0.81 não autoriza presumir compatibilidade no runtime 2.x. A migração completa não foi executada.

### Decisões por ferramenta

1. **Reaproveitar já.** O [SDK instalado](https://unpkg.com/@thatopen/components-front@2.4.4/dist/namespace.d.ts) oferece `LengthMeasurement.createOnPoints`, `SimpleDimensionLine`, `GraphicVertexPicker`, medidas de aresta, face, área e volume. Para uma trena simples bastam poucas adaptações. Manter o filtro dos vértices visíveis de paredes e lajes, as cotas automáticas em eixos locais, o tratamento de formas irregulares e a prioridade de QTO do [CZA](../../packages/ifc/src/dimensions). Para isolamento por elementos inteiros, testar `Hider.isolate` com restauração do estado anterior.
2. **Priorizar no piloto 3.6.** O [raio X nativo de Fragments](https://github.com/ThatOpen/engine_fragment/releases/tag/v3.6.0) aceita `setGhostItems(ids, true)` para atenuar o entorno de uma seleção. Usa pontilhado. Comparar ao alfa contínuo do material atual e a `setOpacity`. Resolver IDs locais por modelo, testar janelas, seleção, cobertura oculta, paredes compartilhadas e PNG. Comparar [vistas por pavimento e elevações](https://github.com/ThatOpen/engine_components/blob/main/packages/core/src/core/Views/index.ts) e [resolução adaptativa](https://github.com/ThatOpen/engine_components/releases/tag/v3.6.0) antes de ampliar a migração.
3. **Manter o gizmo atual.** [Three ViewHelper](https://threejs.org/docs/pages/ViewHelper.html), [bim-view-cube](https://github.com/ThatOpen/engine_ui-components) e [three-viewport-gizmo](https://fennec-hub.github.io/three-viewport-gizmo/api.html) cobrem referências de orientação distintas. O último oferece arestas e cantos, mas a versão 2.2.0 pede Three ≥ 0.162.0. Até [UI-OBC 2.4.4](https://unpkg.com/@thatopen/ui-obc@2.4.4/package.json) pede Components ~2.4.10 e Three ≥ 0.175.0. O SVG já evita interferência no PNG e a integração de foco e trena teria de ser refeita.
4. **Avaliar por falha concreta.** [polyclip-ts](https://github.com/luizbarboza/polyclip-ts) para comparar com `difference` em [planar.ts](../../packages/ifc/src/spaces/planar.ts), convertendo anéis e furos explicitamente. [polylabel](https://github.com/mapbox/polylabel) como candidato de câmera em recintos côncavos. [Manifold](https://github.com/elalish/manifold) ou [three-bvh-csg](https://github.com/gkjohnson/three-bvh-csg) para limites verticais de sólidos adequados. A versão 0.0.19 do último exige Three ≥ 0.179.0. Essas alternativas foram inspecionadas documentalmente.

**Critério de migração** — comparar 2.x e 3.6 em página isolada com o mesmo arquivo e câmera. Medir custo de inicialização, memória, tempo do primeiro corte e ganho em interação. Auditar os consumidores de `FragmentsGroup`, `model.items`, mapas de fragmentos, acesso às malhas e descarte nos módulos de [cena](../../packages/ifc/src/core/index.ts), [apresentação](../../packages/ifc/src/presentation), [plantas](../../packages/ifc/src/plans), [área](../../packages/ifc/src/area), [cotas](../../packages/ifc/src/dimensions) e [captura](../../packages/ifc/src/capture). Repetir os 17 IFC, incluir um projeto independente com `IfcSpace` e conferir [um único runtime Three por aplicativo](../../packages/ifc/scripts/verify-consumers.mjs).
