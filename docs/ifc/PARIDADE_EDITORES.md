# Paridade entre o visualizador do consumidor e o editor IFC

13/12/2026 · Referência anterior `61b95f4` · [Plano de navegação e ambientes](../../IFC_NAVIGATION_AND_SPACES_PLAN.md)

## Resultado no editor IFC

As 13 diferenças do levantamento abaixo foram tratadas. O [adaptador de configuração](../../apps/editor-cza/src/composables/useConfigurationIfc.ts) usa apresentação, orientação e medidas do mesmo pacote do consumidor. A lista de elementos, as vistas do arquiteto e a gravação dos arquivos continuam disponíveis.

### Revisão da área

Ao abrir o IFC associado ou importar um arquivo, o editor mede as lajes do térreo. O [cartão de área](../../apps/editor-cza/src/components/editor/modals/IfcAreaReview.vue) compara essa medida com a área em edição da Casa Base ou da planta. As áreas estimadas dos ambientes são independentes.

| Situação | Resultado |
| --- | --- |
| Área ausente e medição válida | Preenche a edição automaticamente. |
| Área existente, inclusive zero | Preserva o valor. Se houver diferença a duas casas decimais, oferece **Substituir área** e exibe os dois valores antes de **Confirmar substituição**. **Manter área atual** cancela a operação. |
| Medição indisponível, inválida ou sem lajes elegíveis | Mantém a área atual e permite continuar a inspeção do modelo. |
| Nova importação ou novo cálculo | Descarta a confirmação pendente. **Recalcular área visível** considera as lajes visíveis e atualiza o cálculo se a lista de ocultos mudar. |

**Salvar IFC** grava o arquivo separadamente. Para persistir a área aplicada à edição, salve a configuração da Casa Base ou publique o projeto para a planta.

### Inspeção, navegação e arquivos

- O botão ao lado de fechar maximiza ou restaura a janela. O interruptor **Tema escuro** alterna a aparência da cena 3D. A cena oferece orientação, raio X global, trena com encaixe, cotas, foco e alinhamento perpendicular a paredes. O enquadramento inicial considera a posição do modelo na cena.
- Ocultar e restaurar a cobertura preserva as exclusões manuais. Escolher um nível abre a planta. Os dois caminhos de saída recuperam a câmera anterior.
- **Baixar vista em PNG** usa a câmera atual e as cores do modelo, sem envio. **Salvar planta no projeto** gera a imagem estrutural do nível indicado, baixa o PNG e o envia ao projeto. Falhas de carregamento permitem nova tentativa.

### Validação

Passaram os 71 testes do pacote IFC, os 22 do editor, os 15 da interface compartilhada, os 30 do consumidor, as três regressões da Casa Base e a verificação de builds dos dois aplicativos. A auditoria de 17 IFCs manteve o [resultado parcial conhecido](I1_ASTRA.md) em `e96b4d4b`, com quatro ambientes e três vãos incertos.

No Chrome local com `farroupilha/base.ifc`, a [demonstração](../../packages/ifc/scripts/spaces/app.mjs) comparou uma área de teste de 42,00 m² com 58,44 m² medidos, exercitou cancelamento e confirmação, trena, seleção de parede, ambientes e exportações. O envio foi simulado. A persistência no servidor e o toque em dispositivo físico permanecem fora dessa verificação.

## Levantamento original antes das correções

A comparação abrange o [visualizador do consumidor](../../apps/sistema-cza/src/views/EditorView.vue) e o [modal IFC do arquiteto](../../apps/editor-cza/src/components/editor/modals/IfcEditor.vue). O espaço de trabalho de configuração entra apenas quando recebe dados do modal. O diagnóstico usa o código da revisão e as [evidências de integração já registradas](I1_ASTRA.md).

### Diagnóstico original

A principal diferença aparece antes de abrir **Ambientes**. O [adaptador do consumidor](../../apps/sistema-cza/src/composables/useCustomerIfc.ts#L13) inicializa apresentação e medidas. O [adaptador do editor](../../apps/editor-cza/src/composables/useConfigurationIfc.ts#L12) inicializa visibilidade individual e cálculo de área. Ambos usam câmera, plantas, captura e análise espacial. É possível chegar à paridade de inspeção mantendo as ferramentas de autoria.

### Lacunas identificadas em `61b95f4`

| Prioridade | Recurso | Consumidor | Editor do arquiteto | Ação sugerida |
| --- | --- | --- | --- | --- |
| Alta | Aparência 3D | Estúdio claro ou grafite, iluminação, sombras, materiais de vidro, grade e enquadramento inicial de estúdio | Cena padrão do motor, sem controle de tema | Integrar [apresentação](../../packages/ifc/src/presentation/index.ts) e restaurar o tema ao sair da planta. |
| Alta | Orientação | Anel cardinal 3D e bússola na planta. Distingue norte de projeto de norte verdadeiro quando há dados válidos | O cubo funciona, mas o adaptador não publica os dados de orientação na cena | Conferir o anel e a bússola após ativar apresentação. Evitar inferir norte verdadeiro pela fachada. |
| Alta | Raio X global | Alterna o modelo inteiro em 3D | Apenas o raio X do entorno de um ambiente | Expor os dois modos com rótulos distintos e restaurar materiais, sombras e elementos ocultos. |
| Alta | Trena | Dois pontos, encaixe em vértices, distância horizontal ou espacial, limpar e cancelar | Sem ferramenta de medição | Integrar [medidas](../../packages/ifc/src/dimensions/index.ts) e o [desenho de cotas](../../packages/ifc/src/dimensions/IfcDimensionOverlay.vue). Excluir elementos ocultos dos alvos. |
| Alta | Inspeção de elemento | Tipo, cotas XYZ no modelo, área quando disponível, indicação de estimativa e forma irregular | Sem cartão ou cotas equivalentes. As referências do ambiente são outra informação | Compartilhar a apresentação da seleção e manter o elemento independente do ambiente. |
| Alta | Foco e alinhamento | Foca o elemento e alinha a câmera perpendicularmente a uma parede selecionada | A câmera oferece os métodos, mas falta obter e apresentar o alvo selecionado | Reutilizar o alvo de medidas e ligar as ações no editor. |
| Alta | Retorno ao 3D | A saída da planta usa a restauração do motor | O botão de topo chama também `resetCamera()` com posição fixa. A saída por Ambientes usa só `resetPlanView()` | Unificar os caminhos de saída e reservar o reposicionamento para Início. |
| Média | Cobertura | Um comando oculta ou restaura coberturas identificadas | Lista individual de telhados e lajes, sem atalho equivalente | Acrescentar o atalho mantendo a lista. Preservar itens ocultos individualmente ao restaurar o conjunto. |
| Média | Área do projeto | Cartão da área cadastrada para a configuração carregada, oculto para IFC avulso | Calcula área e envia ao editor pai. O modal não compara a área cadastrada com o cálculo | Exibir valores com origem explícita e separar a ação de aplicar o cálculo. |
| Média | Abrir planta | Selecionar um nível abre a planta | O primeiro nível fica pré-selecionado. Mudar o nível só abre a planta se o modo de topo já estiver ativo | Explicitar qual nível está selecionado e distinguir planta de projeção ortográfica. |
| Média | Captura de vista | Permite PNG em 3D ou planta, com cores do modelo e download | Gera a planta do nível selecionado, com cores estruturais, download e envio ao projeto quando associado | Oferecer “Baixar vista” e “Salvar planta no projeto” como ações distintas. |
| Média | Recuperação de erro | Mensagem persistente e nova tentativa de carga do projeto | A falha da carga inicial pode resultar em cena vazia e aviso apenas no console | Distinguir projeto sem IFC de erro na leitura ou transferência. Permitir tentar novamente. |
| Baixa | Espaço de trabalho | Página do visualizador, com dica de uso do cubo | Modal com cabeçalho e área limitada, sem a mesma dica | Avaliar expansão do modal e agrupamento das ferramentas ao ampliar a barra lateral. |

### Recursos já compartilhados

- Cubo, vistas rápidas, projeção perspectiva ou ortográfica, histórico de câmera e retorno à vista inicial. O [menu do cubo](../../packages/ifc/src/camera/gizmo.ts#L1006) também oferece ações específicas ao arquiteto.
- [Painel de ambientes](../../packages/ifc/src/spaces/SpacePanel.vue) com lista por pavimento, minimapa, áreas estimadas, destaque em planta, enquadramento, entrada, retorno, portas, isolamento e raio X contextual. Ambos usam o mesmo Worker e o mesmo contrato.
- Importação local, carregamento do IFC associado, tratamento de planta e exportação de PNG transparente. A finalidade da exportação varia por perfil.

### Diferenças a preservar

| Tema | Comportamento que precisa ser preservado |
| --- | --- |
| Autoria | O arquiteto pode salvar o IFC no projeto. O consumidor baixa o original associado mesmo depois de abrir um arquivo local. |
| Vistas | O arquiteto pode configurar Início e salvar vistas durante a sessão do modelo. A [troca de modelo](../../packages/ifc/src/camera/index.ts#L463) limpa essas vistas. |
| Dados IFC | O arquiteto vê origem, identificador do ambiente, referências de paredes, portas e janelas e IDs das ligações. |
| Visibilidade e área | A [lista de elementos](../../packages/ifc/src/visibility/index.ts) e o [cálculo por lajes do térreo](../../packages/ifc/src/area/index.ts) pertencem ao editor. A [verificação dos builds](../../packages/ifc/scripts/verify-consumers.mjs#L57) protege essa separação. |
| Geometria e enquadramento | O editor filtra também terreno, grades e anotações e usa [limites arquitetônicos](../../packages/ifc/src/internal/bounds.ts). O consumidor enquadra todos os elementos carregados. Comparações de iluminação exigem a mesma câmera e as mesmas categorias visíveis. |

## Roteiro para repetir a validação

1. Abrir `farroupilha/base.ifc` nos dois perfis, igualar a câmera e comparar estúdio, temas, orientação e raio X global. Sair da planta pelos dois caminhos e verificar a vista anterior.
2. Medir a mesma abertura, selecionar uma parede, conferir cotas e vista perpendicular. Repetir com cobertura e uma laje ocultas, inclusive ao trocar de nível.
3. No Ambiente 01, isolar, alternar raio X, passar pela porta #92428 ao Ambiente 04 e voltar. Confirmar restauração da visibilidade e da seleção.
4. Importar um IFC avulso, conferir a origem de cada área e testar separadamente download de vista e geração da planta do projeto. Validar falha de carga, troca de modelo, tela estreita e toque físico.
