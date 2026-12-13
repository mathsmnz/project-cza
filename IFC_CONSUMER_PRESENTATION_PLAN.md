# Plano de apresentação e medidas nos visualizadores IFC do CZA

Para o estado atual do gizmo, os refinamentos de navegação e a divisão de trabalho entre Neon e Codex, consulte o [plano de navegação e ambientes](IFC_NAVIGATION_AND_SPACES_PLAN.md).

Melhorar a leitura do modelo com uma vista 3D de maquete, uma planta legível e medidas em planta e em 3D. O runtime é compartilhado entre `sistema-cza` e `editor-cza`. A primeira adoção do estilo visual é no consumidor e cada interface define como apresentar a área do projeto. Edição de geometria, restrições de movimento e gravação de um IFC modificado ficam para um trabalho futuro.

## Mapa das sugestões

| Tema | Outro agente | Minha proposta | Decisão para o plano |
| --- | --- | --- | --- |
| Luz e materiais | Luz hemisférica, duas luzes direcionais, ACES e sombras suaves enquadradas no modelo. | Dar volume à fachada e legibilidade aos vãos, preservando cores e transparências IFC. | **Entrega 1.** Ajustar a luz primeiro. Comparar ACES e sombras no mesmo IFC, inclusive no celular, antes de fixar os parâmetros. |
| Fundo e grade | Fundo de estúdio claro ou escuro, grade na base do modelo e neblina sutil. | Testar o grafite do protótipo em 3D e manter a planta clara. | **Entrega 1.** Estúdio claro como padrão e grafite como opção no 3D. Grade discreta na base do modelo. Testar neblina se a grade continuar chamando atenção. |
| Planta e PNG | Preservar fundo e sombras na transição para planta e na captura. | Separar o acabamento de maquete 3D da leitura técnica da planta. | **Entrega 1.** Aplicar o estilo ao 3D do consumidor e verificar as transições e a captura transparente. |
| Cubo de vistas | Manter `scissorTest`, melhorar as faces, revisar Cima/Baixo e remover marcador e logs de depuração. | Limpar o cubo e melhorar a leitura das faces junto com o novo visual. | **Entrega 1.** Remover a depuração, testar as vistas verticais e ajustar as faces se a leitura pedir. |
| Enquadrar e dicas | Expor enquadramento e mostrar dicas no rodapé. | Dar acesso direto a **Enquadrar modelo** e usar uma dica breve adaptada ao dispositivo. | **Entrega 1.** Reaproveitar o enquadramento existente. Adicionar dica se a navegação precisar de orientação. |
| Área do projeto | Calcular a área das lajes do térreo ao abrir o IFC. | Mostrar a área cadastrada da configuração correspondente ao IFC exibido. | **Entrega 1.** Fornecer o valor à interface, que controla a exibição. Barra lateral no consumidor. Cartão como opção no editor de arquitetos. |
| Dimensões gerais | Derivar largura, profundidade e altura da caixa arquitetônica. | Mostrar o valor como dimensões externas aproximadas. | **Após validação.** Testar a influência de rotação, beirais e elementos salientes antes de incluir no cartão. |
| Trena | Usar `LengthMeasurement` da dependência That Open já instalada. | Marcar dois pontos e desenhar a cota sobre o modelo. | **Entrega 2.** Medir em planta e em 3D, com encaixe nos vértices visíveis de paredes e lajes e indicação do ponto antes de confirmar. |
| Cobertura e raio X | Adicionar transparência para inspecionar o interior. | Começar com **Ocultar cobertura**, que responde diretamente à necessidade de ver a distribuição interna. | **Entrega 2.** Oferecer ocultação reversível. Avaliar raio X se ela for insuficiente nos modelos de teste. |
| Medidas por elemento | Selecionar com `Highlighter` e mostrar nome, tipo, dimensões pela caixa e áreas da malha. | Reaproveitar a seleção e vincular as cotas ao elemento, com as cores dos eixos do gizmo. | **Entrega 3.** Mostrar as cotas diretamente no modelo. Áreas de superfície e projeção entram se houver um uso definido para o consumidor. |

## Entrega 1 — Aparência 3D e resumo do projeto

1. Definir os perfis de estúdio claro e grafite no runtime `@cza/ifc`. Ativar o claro por padrão no consumidor e oferecer um controle de tema no 3D. Comparar os dois no IFC de Farroupilha, em desktop e celular, mantendo a câmera e o enquadramento ao alternar.
2. Expor **Enquadrar modelo** no visualizador e limpar a depuração do cubo. Conferir a orientação e o retorno à vista 3D depois de selecionar Cima ou Baixo.
3. Fornecer às interfaces a área do projeto em m² vinculada à configuração efetivamente carregada. O valor deve ficar indisponível para um IFC avulso sem vínculo ou se a área cadastrada estiver ausente. A barra lateral do consumidor exibe **Área do projeto** quando disponível. O editor de arquitetos pode consumir o mesmo dado em um cartão, conforme o layout. Formatação e visibilidade ficam a cargo de cada interface. A área geométrica do térreo segue como outra métrica.

**Aceite.** O 3D abre em estúdio claro e permite ativar o grafite mantendo a câmera. Fachadas, vãos e vidros continuam legíveis nos dois estilos. O valor na barra lateral acompanha a variante exibida e some ao carregar um IFC avulso sem vínculo. A planta mantém seu tratamento técnico, o retorno ao 3D recupera o tema escolhido e o PNG mantém a transparência e o enquadramento esperado. Verificar também o editor de configuração, que usa o mesmo pacote IFC.

## Entrega 2 — Medição e leitura do interior

1. Avaliar `LengthMeasurement` no runtime existente e verificar se o encaixe permite restringir os alvos a vértices de paredes e lajes. Se precisar adaptar a seleção, obter os candidatos da geometria visível e aplicar uma tolerância em pixels na tela. Dar preferência a cantos visíveis e indicar o vértice escolhido antes de confirmar cada ponto.
2. Ativar **Medir distância** em planta e em 3D. Em planta, exibir a distância horizontal. Em 3D, exibir a distância espacial entre os pontos, permitindo medir alturas. Manter os pontos em coordenadas do modelo. Permitir cancelar a medição em curso, remover a cota e limpar as medições ao trocar o modelo ou o pavimento.
3. Adicionar **Ocultar cobertura** quando o modelo tiver elementos de cobertura identificáveis. Permitir restaurá-los com o mesmo controle e excluir os elementos ocultos dos alvos da trena. Validar com o IFC de Farroupilha e com um IFC avulso.

**Aceite.** Conferir uma largura conhecida entre cantos em planta e uma altura conhecida em 3D. O ponto confirmado coincide com o vértice indicado em diferentes níveis de zoom. Mouse e toque definem os dois pontos sem disparar medições durante a navegação. A trena considera apenas elementos visíveis após ocultar ou restaurar a cobertura.

## Entrega 3 — Medidas do elemento selecionado

1. Reaproveitar o `Highlighter` para destacar o elemento em planta ou 3D. Exibir as cotas sobre o modelo a partir dos cantos de referência, em X vermelho, Y verde e Z azul, seguindo os eixos locais do elemento. Em planta, exibir as cotas horizontais.
2. Exibir dimensões adequadas ao tipo. Para paredes retas, comprimento, altura e espessura. Para lajes, comprimento, largura e espessura quando a forma permitir descrevê-la dessa maneira. Para portas e janelas, largura e altura. Para formas irregulares, exibir apenas grandezas com significado claro.
3. Priorizar dimensões e quantidades declaradas no IFC com a semântica correspondente. Quando for necessário derivar uma medida, usar os eixos locais ou uma geometria que represente a dimensão pretendida. Identificar estimativas como aproximadas e omitir medidas indisponíveis.

**Aceite.** Selecionar elementos na planta e no 3D, conferir as medidas de uma parede diagonal e de uma esquadria com dimensões conhecidas e limpar as informações ao desfazer a seleção ou trocar de modelo.

## Referências no projeto

- [Visualizador do consumidor](apps/sistema-cza/src/views/EditorView.vue) e [adaptador IFC](apps/sistema-cza/src/composables/useCustomerIfc.ts)
- [Modal IFC do editor de arquitetos](apps/editor-cza/src/components/editor/modals/IfcEditor.vue)
- [Cena compartilhada](packages/ifc/src/core/index.ts), [cubo](packages/ifc/src/camera/gizmo.ts), [plantas](packages/ifc/src/plans/index.ts) e [captura PNG](packages/ifc/src/capture/index.ts)
- [Área da configuração](apps/sistema-cza/src/stores/recommendation.ts) e [cálculo geométrico de área](packages/ifc/src/area/index.ts)
- [IFC de teste de Farroupilha](packages/api/src/demo/assets/farroupilha/base.ifc) e [plano de unificação do runtime IFC](EDITOR_UNIFICATION_PLAN.md)
