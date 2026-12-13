# Visualizador IFC — navegação e ambientes

Plano de coordenação entre Neon e Codex · 12/12/2026 · [Plano de apresentação e medidas](IFC_CONSUMER_PRESENTATION_PLAN.md)

Pesquisa de 13/12/2026 · [Reuso das bibliotecas por checkpoint, testes de corte e detecção nos 17 IFC](docs/ifc/REUSO_BIBLIOTECAS.md)

**Objetivo para o consumidor** — selecionar um ambiente na planta ou na lista, entender onde ele fica, entrar em uma vista útil e voltar à visão geral. A navegação pelo modelo inteiro continua disponível mesmo quando a análise espacial falhar.

## Retomada após compactação ou limite de uso

**Comece pelo registro da sua frente.** Ele contém o ponto de parada, a próxima ação e o histórico de evidências. As duas frentes podem avançar na mesma janela de 5 h. Cada uma mantém seu próprio arquivo para evitar edições simultâneas no plano.

| Frente | Registro de trabalho | Primeiro checkpoint | Pode avançar sem a outra frente até |
| --- | --- | --- | --- |
| Neon · visualizador | [Retomar Neon](docs/ifc/NEON.md) | N1.1 · validar o cubo local | N1, N2 e N3 com dados simulados |
| Astra via Codex · ambientes | [Retomar Astra](docs/ifc/ASTRA.md) | S1.1 · extrair a geometria da base | S1, S2 e S3 com testes e laboratório |

### Como salvar progresso

1. **Ao iniciar**, ler a ficha da frente, o checkpoint correspondente e os limites de alteração abaixo. Rodar `git status --short --branch`, `git rev-parse --short HEAD`, `git diff --stat` e `git diff --cached --stat`. Conferir também os arquivos novos indicados por `??`. Registrar agente, revisão, hora local de São Paulo e escopo antes da primeira edição.
2. **Durante o trabalho**, atualizar a ficha depois de cada resultado reproduzível, antes de testes longos ou compactação prevista e, em tarefas extensas, aproximadamente a cada 20–30 minutos. Se uma etapa crescer, dividi-la no registro, por exemplo S1.3a e S1.3b. Guardar os parâmetros, arquivos e a próxima operação concreta enquanto ainda há contexto.
3. **Ao concluir**, acrescentar uma linha ao histórico com ID, evidência e resultado. Mover a ficha para o próximo ID disponível. Concluir só quando a verificação da linha correspondente passar. Se faltar validação, deixar o ID aberto e indicar exatamente o teste pendente.
4. **Se o limite estiver próximo**, usar a margem restante para salvar o trabalho parcial. Quando o horário de renovação estiver visível, reservar os últimos 10–15 minutos como margem sugerida. O limite pode chegar antes das 5 h. Registrar o horário de retorno apenas se informado pela ferramenta. Não depender de um aviso final.
5. **Ao retomar após corte abrupto**, comparar a ficha com o estado em disco. Se havia comando em execução, verificar se terminou e se há saída válida antes de repeti-lo. Revalidar o menor caso afetado pelo trabalho não registrado. Preservar mudanças alheias. Se a cópia de trabalho for outra, conferir se contém também os arquivos sem commit.

Estados da ficha — **pendente**, **em andamento**, **pausado**, **bloqueado** ou **concluído**. Uma pausa por cota preserva o responsável. Se houver passagem de trabalho, registrar quem assume, quais arquivos estão livres e qual teste falta. Enquanto isso, a outra frente segue com itens independentes. Checkpoints não exigem commit. Sem push sem autorização.

### Mensagem curta para uma nova sessão

> Leia IFC_NAVIGATION_AND_SPACES_PLAN.md e o registro da sua frente em docs/ifc/. Confira o estado local e retome a próxima ação do checkpoint aberto. Preserve o trabalho da outra frente. Atualize a ficha e o histórico conforme avançar, incluindo o que ficou sem validar.

## Quem começa onde

| Responsável | Primeira entrega | Próxima integração |
| --- | --- | --- |
| **Neon** | N1. Validar o gizmo atual nos dois visualizadores e refinar interação, legibilidade e toque. | N2. Receber um alvo de câmera genérico. Testar com um ambiente simulado enquanto S1 avança. |
| **Codex** | S1. Laboratório de cortes e reconstrução dos ambientes do Farroupilha, com etapas visíveis e resultados reproduzíveis. | S2. Entregar polígonos, diagnóstico, exemplo de dados e testes pelo pacote compartilhado. |
| **Neon + Codex** | I1. Comparar os dados simulados com o primeiro resultado real antes de consolidar a API. | Neon conecta lista, destaque e câmera. Codex valida limites, pontos internos e adjacências. |

A divisão acima é a proposta de trabalho. As listas abaixo definem o escopo. O estado de execução fica nos registros de cada frente. Registrar mudanças no contrato aqui antes de depender delas nas duas frentes.

### Estado de partida em 12/12/2026

- **Commit `41a794b`** — temas claro e grafite, enquadramento, área cadastrada, ocultação de cobertura, trena e cotas no modelo. Continuam válidos os critérios do plano anterior.
- **Alterações locais ainda sem commit** — revisão do shading e gizmo SVG com 26 orientações, destaque, arraste, Home, eixos e setas entre vistas alinhadas. O SVG substitui a proposta anterior de desenhar o cubo com `scissorTest`. Conferir se esses arquivos estão disponíveis na cópia de trabalho do Neon antes de alterar o cubo. Evitar reimplementar a partir do commit antigo.
- **Pendente** — validar o novo gizmo com IFC real nos dois aplicativos. O raio X existe no HTML de avaliação e ainda precisa ser implementado no produto. Ocultar a cobertura é uma ação separada.
- **Ambientes** — o visualizador já gera plantas por pavimento. A reconstrução de recintos, a navegação entre eles e o laboratório abaixo são propostas.

### Limites de alteração

| Frente | Arquivos sob responsabilidade |
| --- | --- |
| Neon | [Câmera e gizmo](packages/ifc/src/camera), [apresentação](packages/ifc/src/presentation), integração visual de [medidas](packages/ifc/src/dimensions), controles e componentes Vue de ambos os aplicativos. Preservar as alterações locais de materiais e cobertura. |
| Codex | Novo diretório `packages/ifc/src/spaces/`, testes de espaços, laboratório, dados de referência e exportação `@cza/ifc/spaces` no manifesto do pacote. |
| Integração | Codex concentra eventuais mudanças de leitura no [carregador](packages/ifc/src/core/index.ts). Neon concentra a ligação no [consumidor](apps/sistema-cza/src/composables/useCustomerIfc.ts) e no [editor de arquitetos](apps/editor-cza/src/composables/useConfigurationIfc.ts). Coordenar intervenções em [plantas](packages/ifc/src/plans/index.ts), visibilidade e dependências antes de editar os mesmos arquivos. |

## Neon — apresentação e navegação

### N1 · Refinar o gizmo existente

| Checkpoint | Entrega verificável antes de avançar |
| --- | --- |
| N1.1 | Abrir o mesmo IFC nos dois aplicativos. Registrar capturas de referência, variante, câmera e falhas atuais do cubo SVG. |
| N1.2 | Conferir as 26 orientações, contraste, foco e repouso nos dois temas. Salvar comparação da mesma vista. |
| N1.3 | Validar clique, arraste, teclado, toque e encaixe angular. Testar a trena junto às bordas do gizmo e registrar o aceite de N1. |

- [ ] Comparar as 6 faces, 12 arestas e 8 cantos no claro e no grafite. Ajustar luz aparente, contraste, textos e transição de destaque. Reduzir a opacidade em repouso e recuperar contraste ao receber foco, ponteiro ou toque.
- [ ] Ampliar os alvos pequenos sem capturar os espaços vazios. Resolver sobreposição por proximidade. Distinguir toque, clique e arraste. Garantir teclado, foco visível, redução de movimento e dicas adaptadas ao dispositivo.
- [ ] Preservar distância, zoom e alvo ao trocar de orientação. Verificar o caminho angular mais curto após várias voltas, inclusive em Cima e Baixo. Reservar o reenquadramento para Home, duplo clique em face ou comando explícito.
- [ ] Testar magnetismo angular opcional ao soltar o cubo. Permitir sair facilmente de uma orientação encaixada. Manter separado do encaixe da trena nos vértices.

**Aceite** — orbitar, alinhar e retornar com mouse, teclado e toque sem selecionar geometria nem confirmar pontos da trena. Conferir redimensionamento, telas estreitas, troca de variante, ida e volta da planta e PNG sem gizmo. Registrar as mesmas vistas nos dois temas.

### N2 · Navegar em torno de um alvo

| Checkpoint | Entrega verificável antes de avançar |
| --- | --- |
| N2.1 | Usar o exemplo em L de I1. Demonstrar enquadrar, orbitar, Voltar e Home sem depender dos dados reais de S2. |
| N2.2 | Alternar perspectiva, ortográfica e planta. Comparar alvo, zoom e pontos da trena antes e depois. |
| N2.3 | Validar giros, isométricas e vista perpendicular. Registrar o resultado de cada experimento, inclusive opções adiadas. |

- [ ] Aceitar alvo, limites e direção de vista para modelo, elemento ou ambiente. Enquadrar a seleção e orbitar ao redor dela. Guardar a câmera anterior para **Voltar**. Home restaura o modelo inteiro.
- [ ] Manter os pontos de medição ao orbitar no mesmo contexto e reposicionar as cotas na tela. Ao mudar de pavimento ou modelo, limpar referências incompatíveis.
- [ ] Separar projeção ortográfica de corte em planta. Hoje `toggleProjection(true)` também reposiciona a câmera no topo. Permitir trocar a projeção preservando a vista e oferecer alinhamento ortográfico automático como preferência.
- [ ] Experimentar setas de giro de 90° no plano da tela. Validar o vetor vertical da câmera, a órbita seguinte e o retorno à orientação padrão. Distinguir esse giro das setas existentes que mudam de face.
- [ ] Disponibilizar quatro isométricas superiores, vista perpendicular à parede e acesso à planta por pavimento. Avaliar Home personalizável e vistas salvas no editor de arquitetos.

**Aceite** — testar com seleção deslocada da origem e um ambiente em L. Alternar perspectiva, ortográfica, planta e retorno sem perder o alvo nem inverter os eixos das cotas.

### N3 · Leitura arquitetônica e apresentação

| Checkpoint | Entrega verificável antes de avançar |
| --- | --- |
| N3.1 | Comparar shading, grade e transparências. Verificar a planta e a captura PNG na mesma variante. |
| N3.2 | Ligar e desligar o raio X global com cobertura visível e oculta. Confirmar restauração de materiais e seleção. O modo contextual entra em I1.3. |
| N3.3 | Testar orientação com e sem norte válido. Registrar a alternativa usada quando não há referência. |
| N3.4 | Comparar cotas declaradas e estimadas em parede diagonal, laje irregular e esquadria conhecida. Registrar decisões sobre métricas opcionais. |

- [ ] Avaliar anel de orientação no 3D e bússola compacta em planta. Usar norte verdadeiro somente com referência IFC válida e transformação conferida. Identificar norte de projeto separadamente. A fachada principal depende de definição do projeto.
- [ ] Implementar **Raio X** global e, após I1, contextual. Preservar o destaque e reduzir a opacidade do entorno. Tratar materiais compartilhados e fragmentos com múltiplos elementos. Restaurar materiais, sombras e visibilidade ao sair, inclusive com cobertura já oculta.
- [ ] Validar o shading revisado na variante da captura original. Comparar grade, vidros, sombras e contornos com câmera idêntica. Conferir planta técnica e PNG transparente.
- [ ] Retomar pendências de medidas do plano anterior. Priorizar quantidades IFC compatíveis, omitir dimensões ambíguas de formas irregulares e distinguir estimativas. Avaliar dimensões externas, áreas por elemento e cartão de área do arquiteto conforme utilidade.

## Codex — reconstrução e análise de ambientes

### S1 · Laboratório independente de clipping

| Checkpoint | Entrega verificável antes de avançar |
| --- | --- |
| S1.1 | Carregar a base no laboratório. Salvar comando de abertura, identificação do piso, unidades, transformações e contagens por categoria. |
| S1.2 | Mostrar a seção bruta a 1,20 m do piso. Salvar altura, quantidade de segmentos e imagem sobreposta à planta. |
| S1.3 | Reconstruir contornos. Registrar tolerâncias e um caso de lacuna antes e depois do reparo. |
| S1.4 | Mapear as 12 aberturas e 10 preenchimentos. Mostrar os fechamentos virtuais e justificar o tratamento dos dois casos restantes. |
| S1.5 | Exibir polígonos coloridos, furos, áreas e identificação do exterior. Guardar resultado reproduzível e lista de erros da base. |
| S1.6 | Repetir em duas variantes distintas, uma por vez. Registrar cada arquivo, parâmetros e divergências assim que terminar a execução. |

A inspeção dos 17 IFC de [Farroupilha](packages/api/src/demo/assets/farroupilha) encontrou **zero ocorrências de `IfcSpace`**. O [arquivo base](packages/api/src/demo/assets/farroupilha/base.ifc) contém 16 paredes, 5 portas, 5 janelas, 12 aberturas, 10 relações de preenchimento e 8 lajes, incluindo 2 de cobertura. Investigar as duas aberturas sem preenchimento direto antes de supor que representam passagens distintas.

**Primeiro resultado esperado** — HTML de diagnóstico com o modelo real, seletor de pavimento, altura de corte e tolerâncias ajustáveis em unidades explícitas. Permitir sobrepor ou ocultar cada etapa, selecionar uma região e inspecionar área, limites, origem dos segmentos, avisos e tempo de processamento.

1. **Extrair** geometria por instância, aplicando transformações e unidades uma única vez. Identificar elevação do piso utilizável, paredes, pilares, lajes, coberturas, esquadrias e aberturas. Evitar mobiliário e elementos decorativos.
2. **Seccionar** os triângulos por plano horizontal relativo ao piso. Começar com 1,20 m e comparar outras alturas em casos ambíguos. Gerar segmentos reais para análise independentemente do corte visual, câmera, tema e elementos ocultos.
3. **Reconstruir** contornos. Remover duplicatas, unir extremos próximos, dividir cruzamentos e registrar lacunas. Variar separadamente a tolerância numérica e a distância máxima de reparo. Exibir cada fechamento inferido para revisão.
4. **Tratar vãos** com `IfcRelVoidsElement` e `IfcRelFillsElement`. Reconstituir a faixa da parede no vão apenas para segmentação. Guardar portas como possíveis ligações. Janelas delimitam o recinto. Deduplicar aberturas sobrepostas e preservar passagens abertas incertas.
5. **Calcular regiões livres** pela diferença entre o domínio de piso e a união de paredes, pilares e fechamentos virtuais. Preservar furos e concavidades. Comparar com a região alcançável do exterior em um domínio ampliado. Verificar varandas, pátios, shafts, escadas e pequenas sobras.
6. **Inspecionar** cada região colorida sobre a planta. Registrar vazamentos, fusões, divisões falsas, ausência de piso e geometria inválida. Usar nomes neutros como “Ambiente 01” até haver identificação confiável.

**Decisão técnica** — começar com operações booleanas 2D por pavimento. Se houver falhas persistentes, comparar em exemplos concretos com preenchimento por grade ou voxelização. Reservar CSG 3D para volumes e limites verticais complexos. Uma porta aberta pode conectar dois recintos mesmo após a subtração de sólidos. Nenhuma dessas técnicas, isoladamente, identifica a função de uma sala integrada à cozinha.

**Aceite de S1** — registrar uma planta de referência revisada, parâmetros, áreas e erros por ambiente. Repetir na base e em pelo menos duas variantes com diferenças geométricas verificadas. Comparar cortes e tolerâncias antes de escolher biblioteca ou fixar valores. O número esperado de cômodos deve vir da revisão da planta.

### S2 · Módulo compartilhado e processamento

| Checkpoint | Entrega verificável antes de avançar |
| --- | --- |
| S2.1 | Testar IFC com espaços declarados, ausentes e parciais. Verificar origem, espaços sem geometria e ausência de duplicatas. |
| S2.2 | Exportar o contrato e exemplos real, vazio, parcial e côncavo. Registrar caminhos e versão dos dados. Liberar I1.1 para o Neon. |
| S2.3 | Verificar Worker, cache e descarte de respostas antigas. Trocar o modelo durante a análise e comprovar que o visualizador continua utilizável. |

- [ ] Ler `IfcSpace` e, quando disponíveis, `IfcRelSpaceBoundary`, nomes e quantidades. Verificar a disponibilidade de propriedades e geometria no editor de arquitetos, que exclui `IFCSPACE` da carga visual. Não exibir sólidos de espaços na cena por padrão.
- [ ] Preservar espaços declarados válidos e inferir regiões faltantes sem duplicá-los. Conservar a origem de cada limite e medida. Aceitar espaços declarados sem contorno com indicação de dados incompletos.
- [ ] Organizar extração, seções, limites, polígonos, adjacências e vistas em funções testáveis. Executar a análise pesada em Web Worker, com dados serializáveis. Evitar transferir os buffers em uso pelo renderizador.
- [ ] Usar cache por conteúdo ou versão da variante, pavimento, parâmetros e versão do algoritmo. Cancelar ou descartar respostas antigas ao trocar de IFC. Liberar recursos ao encerrar. A câmera e a seleção continuam funcionando durante o cálculo.
- [ ] Entregar dados simulados e reais para o Neon, incluindo resultado parcial, resultado vazio, ambiente côncavo e caso sem ponto de câmera seguro.

### S3 · Vistas, adjacência e volumes

| Checkpoint | Entrega verificável antes de avançar |
| --- | --- |
| S3.1 | Validar câmera em recinto côncavo, recinto com pilar e caso sem posição segura. Entregar exemplos para I1.2. |
| S3.2 | Conferir o grafo com portas internas, externas e incertas. Registrar conexões rejeitadas e motivo. |
| S3.3 | Comparar extrusão simples e limites verticais complexos. Registrar erro, custo e decisão sobre CSG. A edição manual permanece futura. |

- [ ] Encontrar um ponto interno afastado de paredes, furos e obstáculos. Testar posições próximas às entradas e direções com boa visibilidade. Validar altura dos olhos, piso, teto e colisões. Evitar usar o centro da caixa como posição interna garantida.
- [ ] Amostrar os dois lados de cada porta e associar as regiões. Distinguir porta externa, conexão interna e ligação incerta. Gerar grafo para navegação, minimapa e percurso sugerido. Verificar a passagem antes de animar a câmera através dela.
- [ ] Estimar pé-direito pelo piso e limite superior reais. Extrudar o polígono quando o teto for plano. Avaliar interseções ou CSG para coberturas inclinadas, desníveis e pé-direito duplo. Omitir volume sem evidência geométrica suficiente.
- [ ] Fase futura do arquiteto — nomear, unir, dividir com fronteiras virtuais, corrigir limites e escolher vistas. Persistir metadados associados à versão do projeto, preservando o IFC original.

## I1 · Contrato proposto para trabalho em paralelo

| Checkpoint | Dependências | Neon | Astra via Codex |
| --- | --- | --- | --- |
| I1.1 · Dados | N2.1 e S2.2 | Trocar o exemplo em L por uma região real. Testar lista, planta e estados sem resultado. | Conferir escala, eixos, área e contorno da mesma região. |
| I1.2 · Vistas | I1.1 e S3.1 | Entrar, voltar e ocultar a ação quando a câmera for inválida. | Verificar que o ponto interno e a direção correspondem à região selecionada. |
| I1.3 · Contexto | I1.2, N3.2 e S3.2 | Testar isolamento, raio X contextual e navegação por porta. | Conferir parede compartilhada, portas e regiões adjacentes. |
| I1.4 · Regressão | I1.3 e S2.3 | Registrar testes dos dois aplicativos, temas e PNG. | Registrar testes geométricos e desempenho por arquivo. Salvar o resultado de cada IFC separadamente. |

Cada frente registra sua parte de I1 com a mesma revisão do contrato, variante e região de referência. Considerar a integração concluída quando os dois registros tiverem evidências compatíveis. Se houver divergência, guardar a entrada e a diferença observada antes de alterar o contrato.

Codex fornece dados no sistema local do visualizador, após normalização para metros, com Y vertical e piso no plano XZ. Neon controla câmera, estilo e interface. Os identificadores de elementos pertencem ao modelo carregado. Os anéis são fechados implicitamente, sem repetir o primeiro ponto.

```ts
type XZ = [x: number, z: number]
type XYZ = [x: number, y: number, z: number]
type Footprint = { outer: XZ[]; holes: XZ[][] }

interface SpaceRegion {
  id: string
  storeyId: string
  name?: string
  source: 'ifc' | 'inferred' | 'manual'
  floorY: number
  footprints: Footprint[]
  area?: { m2: number; source: 'ifc' | 'estimated' }
  heightM?: number
  volumeM3?: number
  elements: { walls: number[]; doors: number[]; windows: number[] }
  links: { doorId: number; to?: string; kind: 'internal' | 'external' | 'unknown' }[]
  views: { kind: 'interior' | 'isometric' | 'elevation'; eye: XYZ; target: XYZ }[]
  warnings: string[]
}
```

O módulo deve expor estado observável seguindo o [padrão do pacote](packages/ifc/src/internal/signal.ts), com modelo, pavimento, regiões e estado de análise. Prever carregamento, sucesso, resultado parcial, vazio e erro. Ocultar ações sem dados suficientes. Uma lista vazia de vistas mantém a localização em planta disponível quando há contorno.

**Exemplo para começar** — Neon pode testar um piso em L com anel `[[0,0],[5,0],[5,2],[2,2],[2,4],[0,4]]`, sem furos, a Y = 0. A área é 14 m². O centro da caixa fica na borda. Usar `eye = [1,1.55,3]` e `target = [1,1.55,1]` para testar a vista interna.

### Experiência por interface

| Ação | Consumidor | Arquiteto |
| --- | --- | --- |
| Descobrir ambientes | Barra lateral por pavimento, nome e área com ≈ quando estimada | Lista ou cartão com origem, limites e avisos |
| Localizar e medir | Destacar na planta, enquadrar, cotar e voltar | Inspecionar contorno, aberturas e referências IFC |
| Inspecionar em 3D | Isométrica sem cobertura, isolamento, raio X contextual e vista interna | Também elevações, alinhamento perpendicular e vistas salvas |
| Explorar | Navegar por portas, visualizar posição no minimapa e alternar ambientes | Revisar conexões e definir percurso preferido |
| Evolução opcional | Sequência de vistas para apresentação | Explodida e ajustes de ambientes por metadados |

**Regras de integração** — distinguir seleção de elemento e de ambiente. Preservar o estado anterior de câmera, projeção, corte e visibilidade ao voltar. Uma parede pode pertencer a dois ambientes ou atravessar vários. Para isolamento preciso, recortar a apresentação com base no contorno em vez de ocultar indiscriminadamente a parede inteira. Manter a área cadastrada do projeto independente da soma das áreas inferidas.

## Verificação conjunta

| Cenário | Evidência esperada |
| --- | --- |
| Retângulo, L, pilar interno e parede diagonal | Áreas conhecidas, furos preservados e ponto de câmera dentro do espaço livre |
| Porta, janela, vão aberto e fresta numérica | Dois recintos conectados por porta, nenhuma ligação por janela e avisos para casos ambíguos |
| Planta aberta, varanda e múltiplos pavimentos | Sem nomes inventados, exterior identificado e nenhuma união entre andares |
| IFC com espaços completos, parciais e ausentes | Origem rastreável, sem duplicação. Incluir amostra além do Farroupilha |
| Variante trocada durante o cálculo | Nenhuma região ou câmera da versão anterior aplicada à nova cena |
| Dois aplicativos, temas, planta, trena e captura | Navegação reversível, cotas coerentes, PNG transparente e sem controles |
| Desempenho | Registrar tempo, memória e responsividade com e sem cache. Comparar os 17 IFC antes de habilitar a inferência por padrão |

Executar os testes e a verificação de tipos de `@cza/ifc`, os testes dos aplicativos alterados e [a verificação dos dois consumidores](packages/ifc/scripts/verify-consumers.mjs). Anexar ao registro da entrega o modelo, a variante, o resultado esperado e o observado.
