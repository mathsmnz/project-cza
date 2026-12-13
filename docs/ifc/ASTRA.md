# Astra via Codex · geometria e ambientes

[Plano e protocolo de retomada](../../IFC_NAVIGATION_AND_SPACES_PLAN.md) · [Registro do Neon](NEON.md)

## Ficha de retomada

| Campo | Valor atual |
| --- | --- |
| Responsável e estado | Astra via Codex · **I1.1–I1.4 implementados e verificados localmente nas duas telas** |
| Última atualização | 13/12/2026 04:08 SP · c5b4294 com alterações locais. |
| Base e último checkpoint concluído | main em c5b4294 · S1, S2 e S3 concluídos. I1.4 com evidências da frente Astra. |
| Próxima ação | Comparar com o registro independente do Neon. A ligação das telas já existe. Rever em sessão autenticada e com toque físico. |
| Arquivos e alterações parciais | packages/ifc/src/spaces, core, plans, camera, capture, manifesto, scripts e testes. EditorView, useCustomerIfc, IfcEditor, useConfigurationIfc, tsconfig do consumidor e testes dos dois aplicativos. |
| Evidência e pendências | [Resultados por arquivo e nas duas telas](I1_ASTRA.md). Builds incluem spaces. O ensaio da interface usa transporte local e movimento reduzido. |
| Decisões e dependências | IFC em metros, paredes retas e lajes horizontais. A inferência só começa ao abrir Ambientes. A planta usa o piso medido. O efeito visual de contexto não modifica quantitativos. |
| Comando ativo, bloqueio ou retorno | Nenhum comando ativo. Verificações locais concluídas. |
| Próximo checkpoint | Aceite conjunto de I1 conforme o protocolo dos dois registros. |

Para cada ensaio, registrar arquivo ou hash, pavimento, elevação do piso, altura relativa do corte, unidades, tolerâncias, versão do algoritmo, resultado esperado e observado. Conservar o menor exemplo que reproduz uma falha. Para análises em lote, registrar cada variante concluída e a próxima pendente. Reutilizar resultados somente quando entrada, parâmetros e versão coincidirem.

## Como atualizar

Substituir os campos da ficha acima a cada avanço. Manter o histórico abaixo. Antes de uma pausa, registrar qualquer comando ainda em execução, como consultar o resultado e o próximo teste. Se o processo for interrompido, conferir primeiro o que ficou no disco. Usar caminhos relativos ao repositório para indicar evidências disponíveis às duas frentes. Se a evidência for local, registrar também como reproduzi-la.

## Histórico

| Data e hora de São Paulo | ID e estado | Revisão e arquivos | Verificação e resultado | Próxima ação ou repasse |
| --- | --- | --- | --- | --- |
| 12/12 21:30 | S1.1 em andamento | c5b4294 · scripts/spaces/extract.mjs | base.ifc · 63 instâncias geométricas. Cinco portas coincidem com quatro lajes a Y=0 m. Outras duas lajes a 2,38 m sem portas. | Gerar laboratório e conferir corte. |
| 12/12 21:32 | S1.1 concluído | c5b4294 · laboratório v1 | 16 paredes, 1 pilar, 8 lajes (2 de cobertura), 5 portas, 5 janelas e 12 aberturas. Contagens esperadas confirmadas. | Cortar a 1,20 m. |
| 12/12 21:34 | S1.2 concluído | seção v1 · base.ifc | 203 segmentos sobre 4 lajes. 23 testes, regressão IFC real, tipos e verify-consumers passaram. Vite avisou sobre chunks >500 kB. | S1.3 |
| 12/12 21:39 | S1.3 concluído | planar.ts e planar.spec.ts | Base a 1,20 m com ε de 0,00001 / 0,001 / 0,1 mm e reparo desligado. 23 contornos, 3,106716 m² somados, sem extremos soltos. Fresta sintética de 2 mm em quadrado de 1 m² aberta com limite de 1 mm e fechada com 2 mm. Três testes e tipos passaram. | Mapear vãos. |
| 12/12 21:41 | S1.4 em andamento | extract.mjs e planar.ts | 12 vãos e 10 preenchimentos. Na parede #111417 os vãos #184076 e #184109 de 3,048 m de profundidade coincidem após recorte a 0,10 m com #184059 e #184092, portas #45735 e #87083. Nove faixas a 1,20 m. A janela #165517 inicia a 1,50 m e totaliza dez a 1,60 m. | Exibir no SVG e testar. |
| 12/12 21:44 | S1.4 concluído | laboratório v2 | Fechamentos visíveis em laranja e azul. verify-base.mjs confirma pares duplicados e 5 / 9 / 10 fechamentos a 0,80 / 1,20 / 1,60 m. | Conferir regiões. |
| 12/12 21:44 | S1.5 concluído | base.ifc · ε 0,001 mm · reparo 0 | Revisão visual no Chrome e teste com IFC real. Quatro regiões internas nas três alturas, sem falhas de fechamento. Áreas 16,328 / 7,797 / 7,487 / 4,843 m². Exterior de 17,797 m² com furo do pilar e faixa isolada de 0,171 m² a revisar na laje #183705. | Ensaiar variantes. |
| 12/12 21:44 | S1.6a concluído | c89fa76c…9029.ifc · SHA-256 3f051b08…5d31 | Y=0, corte 1,20 m, ε 0,001 mm, reparo 0. 19 paredes, 282 segmentos, 14 fechamentos. Chrome confirma ambiente contínuo ampliado (32,989 m²), outros 7,797 / 7,487 / 4,843. Exteriores 17,099 e 0,160 m². Sem lacunas, revisar faixa pequena. | Abrir 7d0e869a. |
| 12/12 21:45 | S1.6b concluído | 7d0e869a…57c8.ifc · SHA-256 1fb1ab7d…674e | Y=-1,50 m, corte relativo 1,20 m, ε 0,001 mm, reparo 0. 26 paredes, 352 segmentos, 15 fechamentos. Chrome confirma seis regiões (26,919 / 24,622 / 22,362 / 7,797 / 7,487 / 4,843 m²), quatro exteriores (5,928 / 3,941 / 0,312 / 0,132 m²). Sem lacunas. Revisar as faixas junto às entradas. | Regressão. |
| 12/12 21:47 | S1.6 concluído | c5b4294 + laboratório v2 | Três IFC × três alturas com mesmas áreas internas a 0,001 m² por arquivo. 29 testes unitários, três regressões IFC, tipos e verify-consumers passaram. Vite avisou sobre chunks acima de 500 kB. DOM simulado confirmou seleção, limites, visibilidade e retorno a 1,20 m. | S2.1 |
| 12/12 22:18 | S2.1 em andamento | ../Sistema-CZA/Haus.ifc · IFC4 · SHA-256 70cc8ff245fc0894201d96496c031005a5cbd7a96b22d8a1b87c5a883fb77994 | 7 IfcSpace, 81 limites e 7 NetFloorArea. Seis espaços no #479 e um no #35065. Carga independente. | Verificar conciliação. |
| 12/12 22:20 | S2.1 concluído | tests/spaces-models.spec.mjs e src/spaces | Haus com 6+1 declarações. Ao retirar #34763 da lista em memória, a diferença recuperou apenas a cozinha de 16,305 m². Sem sua geometria, o nome e a área ficaram disponíveis sem duplicação. Farroupilha sem declarações mantém 4 regiões internas. | Exportar v1. |
| 12/12 22:22 | S2.2 concluído | @cza/ifc/spaces · v1 | Exemplo real em @cza/ifc/spaces/farroupilha.json e casos concave, partial e empty em @cza/ifc/spaces/examples. Região inferred:36:1, Y=-0,5588 no visualizador. Snapshot e testes Haus passaram. | I1.1 disponível para Neon após N2.1. |
| 12/12 22:26 | S2.3 em validação | check-worker.mjs · Chrome headless | Variante 7d0e869a substituída pela base. Somente a base publicou sucesso. 27 quadros com rotação de câmera Three em 425 ms, cache 0,1 ms. Teste isolado, sem a interface dos aplicativos. | Verificações do pacote e consumidores. |
| 12/12 22:29 | S2.3 concluído | v1 · client.ts, worker.ts e testes | 46 testes do pacote, 13 do editor, 27 do consumidor, 3 regressões IFC, tipos e verificação dos dois builds passaram. Vite avisou sobre chunks grandes. | S3.1 e I1.1. |
| 12/12 22:54 | S3.1 concluído | interior.ts e spaces-navigation.spec.ts | Olhos a 1,55 m, folga lateral 0,30 m e vertical 0,20 m. Vistas válidas no L, pilar e quatro ambientes da base. Sem vista em faixa de 0,50 m, sem laje, sem teto ou com teto a 1,65 m. | Exemplo real atualizado para I1.2. |
| 12/12 22:54 | S3.2 concluído | doors.ts | Portas internas #87083, #45735 e #92428 ligam o ambiente 01 a 02, 03 e 04. Externas #602 e #147404. O domínio ampliado identifica exterior mesmo sem laje além da soleira. Rejeições testadas por obstrução, ambiguidade e ausência de altura útil. | Validar com Neon em I1.3. |
| 12/12 22:59 | S3.3 em validação | audit.mjs · 17 IFC | A primeira leitura encontrou vistas em 78 regiões. Incluídos corpos próprios de IfcRoof além de lajes. Agora 86 de 86 vistas, 66 portas internas, 50 externas e 37 volumes. e96b4d4b ficou parcial por três vãos incertos. | Validar o pacote. |
| 12/12 23:01 | S3.3 concluído | volume.ts · laboratório v3 | 52 testes, tipos, três regressões IFC e verify-consumers passaram. Vite sinalizou chunks grandes. Planta da base revisada no Chrome. Seleção via porta e visibilidade testadas em DOM simulado. | Integrar contrato v1 com Neon. |

### Referências S3

O laboratório mostra câmera e alvo por região. Selecionar o ambiente na planta ou na lista para inspecionar altura, volume disponível e portas. Clicar em uma ligação interna seleciona o destino. A interface do laboratório usa apenas a segmentação física. O pacote considera também os espaços declarados.

A referência real para I1.2 é o [exemplo Farroupilha](../../packages/ifc/src/spaces/farroupilha.json). O ambiente 01 tem olho [0,476545 / 0,9912 / 6,484722] e alvo [-2,121531 / 0,9912 / 4,984722] em XYZ. Os [exemplos sintéticos](../../packages/ifc/src/spaces/examples.ts) incluem L, pilar e vista indisponível. A busca é amostral, com até 18 × 18 candidatos por polígono, pontos próximos das entradas e 24 direções. Considera paredes, pilares, esquadrias, lajes e coberturas do recorte. Mobiliário e objetos decorativos ficam fora da análise. Cada ligação indica adjacência. Não garante um trajeto animado livre entre duas câmeras. Confirmar o percurso no visualizador antes de animar.

A auditoria dos 17 arquivos gerou um JSON por IFC em packages/ifc/dist/spaces/audit. A 1,20 m, ε 0,001 mm e reparo zero, cada uma das 86 regiões passou na verificação do ponto de câmera, da altura livre e de 101 amostras até o alvo. As ligações internas têm retorno pela mesma porta. Análise em Node de 121 a 462 ms por IFC, fora leitura e cache. Não é medição da interface. Na variante e96b4d4b, #165703 e #165717 não têm preenchimento nem seção da parede #165690 nessa altura. #165777 corta parcialmente #165767 e não tem preenchimento. Os três ficaram incertos, sem criar portas.

A estimativa de volume exige cobertura horizontal integral no piso e no teto, descontando furos e recusando faces intermediárias. Na base, os ambientes 01 a 03 têm pé-direito de 2,30 m. O 04 cruza limites distintos e não recebeu volume. Ensaio de 5 × 4 m a 2,50 m resultou em 50 m³, erro zero, 16,1 ms para 200 chamadas. Um plano inclinado de 2 a 3 m resultou em omissão em 3,8 ms para 200 chamadas. Usar uma extremidade como altura constante daria 40 ou 60 m³, erro de 20%. Adiar CSG até haver necessidade de medir volumes complexos. Não houve ensaio de desempenho com CSG.
### Histórico I1

| Data e hora de São Paulo | ID e estado | Revisão e arquivos | Verificação e resultado | Próxima ação ou repasse |
| --- | --- | --- | --- | --- |
| 13/12 01:57 | I1.1 · Astra | base.ifc, v1, inferred:36:1 · consumidor | 114 vértices dos quatro contornos na cena Three. O primeiro ensaio mediu 0,145436 m até a parede mais próxima em [-2,017175 / 3,051002], no vão de uma porta. Conferidos dois pontos de vão nos lintéis a 2,20 m e 112 a 1,20 m. Maior desvio 0,0000002381 m. | Correspondência pelo GlobalId real da planta e expressID 36. |
| 13/12 01:58 | I1.1 e I1.2 · Astra | base.ifc, v1, inferred:36:1 · dois perfis | Mesma geometria e áreas nos dois perfis. Conferidos quatro pisos por raycast e cada posição e alvo da câmera. Entrar, enquadrar e dois retornos com desvio máximo de câmera < 1e-12 m. | Aguardar evidência do Neon nas interfaces. |
| 13/12 02:04 | I1.3 · Astra | base.ifc, v1, inferred:36:1 · dois perfis | Cinco portas conferidas contra as relações do IFC, três retornos internos pelas paredes compartilhadas e duas saídas externas. | Validar navegação contextual com Neon. |
| 13/12 02:10 | I1.4 · Astra | [Lote dos 17 IFC](I1_ASTRA.md) · v1 | 86 ambientes por perfil. Corrigida a distinção entre #36 e #40 de 8cbe831d. Passaram 61 testes IFC, 3 regressões reais, 13 testes do editor, 27 do consumidor, tipos IFC e verify-consumers. Vite avisou sobre chunks > 500 kB. | Comparar com os dois aplicativos após a ligação do pacote. |
| 13/12 03:42–04:08 | I1.1 a I1.4 · integração local por Astra | c5b4294 com trabalho paralelo N1–N3 preservado. Base, contrato v1, inferred:36:1. | [Ensaio de referência](I1_ASTRA.md) nas duas telas, corte corrigido, percurso pela porta #92428, retorno, isolamento e PNG. 66 testes IFC, 30 do consumidor, 13 do editor, três regressões IFC, tipos dos três projetos e builds passaram. Aviso Vite de chunks > 500 kB. | Neon pode revisar a integração existente. Aceite conjunto em aberto. |

### Integração S2 e I1.1

Para as telas Vue, usar `createSpaceExplorer` de `@cza/ifc/spaces/explorer` com `levels.setCutHeight`, chamar `attach(bytes, name)` somente após a publicação do modelo e renderizar `@cza/ifc/spaces/SpacePanel.vue`. Abaixo está o fluxo de baixo nível para outros consumidores.

Usar [o contrato v1](../../packages/ifc/src/spaces/contract.ts) e [a base real](../../packages/ifc/src/spaces/farroupilha.json). O arquivo contém somente regiões internas, com coordenadas arredondadas a seis casas. A primeira região corresponde a cerca de 16,328 m². Ambos os carregadores de teste produziram translação (-8,00371037, -0,6588, 10,35575475) na base. A matriz do modelo carregado prevalece sobre a do laboratório. A leitura independente aplica a transformação entre os dois referenciais.

```ts
import { createSpaceAnalysis, getSpaceStoreys } from '@cza/ifc/spaces'

const analysis = createSpaceAnalysis(viewer)
const stop = analysis.state.subscribe(updateSpaceList)
// Após viewer.load concluir, com o ArrayBuffer do mesmo IFC.
const floors = await getSpaceStoreys(viewer)
const floor = floors.find(f => f.planId === selectedPlan.id)
if (floor) analysis.analyze({ model: 'farroupilha/base.ifc', revision: contentHash, storeyId: floor.storeyId, bytes })
// Na desmontagem
stop()
analysis.dispose()
```

Os estados são idle, loading, success, partial, empty e error. A revisão deve mudar ao substituir o conteúdo. A chave de cache inclui modelo, revisão, versão do algoritmo, pavimento, matriz e parâmetros. O cache em memória retém até quatro resultados. A troca de modelo cancela o Worker e limpa os dados publicados. O chamador mantém seu ArrayBuffer. Em modelos de vários pavimentos sem geometria declarada, o Worker associa as portas ao pavimento por contenção IFC. Passar floorY em metros locais quando a elevação for ambígua. Os IDs inferidos são locais ao resultado. As listas de vistas e conexões estão preenchidas quando há evidência suficiente.

Com IFCSPACE excluído da cena, o carregador OBC manteve as sete propriedades do Haus sem instâncias visíveis de espaços. O web-ifc emitiu mensagens de tipos de malha não suportados, entre eles IfcBoundingBox e IfcGeometricCurveSet. As sete geometrias de corpo e respectivas quantidades permaneceram disponíveis. O teste de Haus usa o arquivo externo local quando disponível. A amostra mínima tests/fixtures/declared.ifc cobre o caso sem contorno em qualquer checkout. Uma declaração sem contorno deixa possíveis correspondências pendentes para evitar duplicação. O laboratório HTML continua dedicado à inferência geométrica de S1.

Para repetir a medição do Worker, executar `node packages/ifc/scripts/spaces/check-worker.mjs` e abrir o endereço local impresso em até 90 segundos. O teste compila o Worker via Vite, carrega dois IFC, movimenta uma câmera Three durante o cálculo e confere troca, buffers e cache. O servidor encerra após receber o resultado. A medição não inclui renderização da cena dos aplicativos.

### Referências de S1.3 a S1.6

O comando lab.mjs salva index.html, section.svg e report.json por hash em packages/ifc/dist/spaces/ (saída local ignorada pelo Git). Cada arquivo pode ser reproduzido individualmente. O SVG e o relatório representam o corte inicial. A lista e a planta respondem às mudanças no HTML. O relatório registra a origem dos segmentos e as relações de cada vão. Aberturas incertas permanecem abertas.

A revisão das plantas geradas indicou duas regiões retangulares e duas côncavas na base e na primeira variante. Na segunda variante há duas regiões internas adicionais. As áreas estimadas servem de referência de regressão geométrica. Não houve conferência independente com uma tabela de áreas do arquiteto. As faixas externas pequenas permanecem no resultado. O limiar de 0,25 m² é apenas um aviso do laboratório.

O algoritmo divide arestas e testa os dois lados de cada trecho para subtrair sólidos do piso e de um domínio ampliado. O componente que alcança o limite ampliado identifica o exterior. A busca de interseções é quadrática e experimental. Não habilitar por padrão antes de comparar os 17 IFC conforme o plano. A tolerância de reparo é independente de ε e começa em zero.

### Referência S1.1 e S1.2

Node 24.12 e web-ifc 0.0.66. Rodar lab.mjs abaixo e abrir o index.html indicado. O diretório local packages/ifc/dist/spaces/0bf1c8da9baed2d58b55d042da9a40ca0e4c086262870c502434912179335a82/ usa o SHA-256 da base e inclui section.svg e report.json do corte inicial. Passar um caminho IFC como argumento para outra entrada.

IFC2X3, pavimento #36 Nível 2 com elevação declarada de 2,48 m. COORDINATE_TO_ORIGIN ativo, primeira parede #283, translação de coordenação em metros (-10,310750, -0,100000, 7,404753) já incluída em flatTransformation aplicada uma vez por instância. Y vertical, planta XZ. Lajes #92587, #92619, #183704 e #183705 a Y=0. Coberturas #111537 e #111566 excluídas.

Seção bruta de paredes e pilar com tolerância 0,001 mm, sem reparo. Em DOM simulado, 0,80 / 1,20 / 1,60 / 4,00 m deram 187 / 203 / 207 / 0 segmentos. Retorno a 1,20 m reproduziu 203. SVG validado como XML. As contagens são referência de regressão, sem inferência do número de ambientes.

## Comandos a partir da raiz

```sh
node packages/ifc/scripts/spaces/lab.mjs
node packages/ifc/scripts/spaces/lab.mjs packages/api/src/demo/assets/farroupilha/c89fa76ce653deb45c9f2c1c3ddc9561b50ef2d2426f4fae792c2e0151609029.ifc
node packages/ifc/scripts/spaces/lab.mjs packages/api/src/demo/assets/farroupilha/7d0e869a646a7d6d83b8fc390ef62c394ebe01763e84982740b7f095bebd57c8.ifc
node --test packages/ifc/scripts/spaces/verify-base.mjs
node packages/ifc/scripts/spaces/audit.mjs
git status --short --branch
git rev-parse --short HEAD
git diff --stat
git diff --cached --stat
pnpm --filter @cza/ifc test:unit
pnpm --filter @cza/ifc check-types
node packages/ifc/scripts/verify-consumers.mjs
```

Rodar a verificação dos consumidores na integração do pacote. Antes de iniciar, registrar o comando ativo para que a sessão seguinte consiga distinguir uma execução incompleta de um teste concluído.
