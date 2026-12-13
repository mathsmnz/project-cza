# I1 · Ensaio de ambientes no visualizador compartilhado

13/12/2026 · Astra via Codex · c5b4294 com alterações locais · contrato v1 · [registro de integração](ASTRA.md).

## Cena de referência

Farroupilha, `base.ifc`, SHA-256 `0bf1c8da9baed2d58b55d042da9a40ca0e4c086262870c502434912179335a82`. Pavimento #36, Nível 2, GlobalId `3itRTQG8nF$P5dkfWsB6ls`. Piso em Y = −0,5588 m no visualizador. Planta XZ em metros, corte relativo a 1,20 m, ε de 0,001 mm, reparo zero. Referência da interface em `inferred:36:1`, área estimada de 16,327657 m².

O [ensaio](../../packages/ifc/scripts/spaces/verify-scene.mjs) compara o resultado do Worker com a [referência v1](../../packages/ifc/src/spaces/farroupilha.json) e as malhas instanciadas da cena Three. Os dois perfis produziram os mesmos resultados.

- As quatro áreas coincidiram com a referência a 0,00001 m². Dos 114 vértices, 112 coincidiram com paredes no corte e dois foram conferidos acima dos vãos a 2,20 m. Desvio máximo de 0,0002381 mm para tolerância de 1 mm.
- Os quatro raios verticais encontraram o piso sob o observador com erro máximo de 0,00000676 mm. Olho e alvo ficaram dentro do respectivo ambiente. Enquadrar, entrar e voltar duas vezes recuperaram a posição, a direção, o zoom e a projeção inicial. Desvio máximo entre câmera e vista proposta de 1,28 × 10⁻¹⁵ m.
- As relações IfcRelFillsElement e IfcRelVoidsElement confirmaram cada parede hospedeira. A partir do ambiente 01, as portas #602 e #147404 dão para o exterior pelas paredes #98 e #174. A porta #92428 liga ao 04 pela parede #503. As portas #45735 e #87083 ligam ao 03 e ao 02 pela parede #111417. As três ligações internas têm retorno pela mesma porta.

## Troca de modelos

Cada par mostra **consumidor / arquiteto**. Arquivos identificados pelo prefixo do nome em `packages/api/src/demo/assets/farroupilha`. Uma passagem por perfil em Chrome headless com WebGL por software e movimento reduzido. A primeira consulta começa após carregar a cena e inclui inicialização do Worker, transferência, análise e espera pelo quadro de leitura. A segunda repete a mesma solicitação com o cache disponível. A coluna de quadros conta chamadas de requestAnimationFrame durante a espera. A memória vem de usedJSHeapSize após a segunda consulta e exclui a memória da GPU e a medição separada do Worker.

| IFC | Piso IFC | Ambientes | Estado | Primeira (ms) | Cache (ms) | Quadros | Heap JS (MiB) |
| --- | ---: | ---: | --- | ---: | ---: | ---: | ---: |
| base.ifc | 36 | 4 | success | 1075 / 1303 | 0,3 / 0,2 | 8 / 6 | 52 / 56 |
| 2150c0cc | 36 | 6 | success | 1462 / 1256 | 0,3 / 0,3 | 8 / 6 | 85 / 76 |
| 3fb6c15e | 36 | 6 | success | 1429 / 1701 | 0,4 / 0,3 | 8 / 7 | 88 / 93 |
| 645d58f6 | 36 | 5 | success | 1674 / 1635 | 0,4 / 0,4 | 9 / 7 | 101 / 106 |
| 74e5c624 | 36 | 5 | success | 2078 / 1427 | 0,3 / 0,2 | 11 / 6 | 107 / 119 |
| 7be969fb | 36 | 5 | success | 1672 / 1434 | 0,2 / 0,3 | 9 / 6 | 151 / 125 |
| 7d0e869a | 36 | 6 | success | 1418 / 1729 | 0,3 / 0,2 | 8 / 7 | 124 / 113 |
| 84810bfe | 36 | 5 | success | 1094 / 1173 | 0,5 / 0,2 | 7 / 6 | 116 / 109 |
| 886ca71c | 36 | 5 | success | 1090 / 1290 | 0,2 / 0,3 | 7 / 6 | 132 / 118 |
| 8cbe831d | 36 | 0 | empty | 798 / 887 | 0 / 0,1 | 6 / 5 | 135 / 143 |
| 8cbe831d | 40 | 5 | success | 1692 / 1101 | 0,2 / 0,4 | 8 / 3 | 135 / 143 |
| 9b31d4ed | 36 | 4 | success | 931 / 1306 | 0,2 / 0,2 | 7 / 6 | 154 / 147 |
| b8529442 | 36 | 5 | success | 1123 / 1340 | 0,3 / 0,3 | 7 / 6 | 144 / 165 |
| b9ba74f3 | 36 | 6 | success | 1643 / 1242 | 0,5 / 0,2 | 9 / 6 | 154 / 120 |
| c1f34c2b | 36 | 6 | success | 1539 / 1661 | 0,4 / 0,4 | 8 / 7 | 187 / 146 |
| c89fa76c | 36 | 4 | success | 1636 / 1205 | 0,3 / 0,2 | 12 / 6 | 183 / 182 |
| d8c656f1 | 36 | 5 | success | 2045 / 1229 | 0,3 / 0,2 | 11 / 6 | 185 / 179 |
| e96b4d4b | 36 | 4 | partial | 1356 / 1285 | 0,3 / 0,1 | 9 / 6 | 143 / 160 |

Os dois perfis encontraram 86 ambientes em 17 arquivos. A mediana das 18 primeiras consultas foi de 1.445,5 ms no consumidor e 1.296,5 ms no arquiteto. A repetição levou até 0,5 ms na resolução disponível. O estado anterior foi limpo a cada troca. Estes resultados não estabelecem uma taxa de quadros de produção ou ausência de vazamentos de memória.

Em `8cbe831d`, o nível de corte #36 ficava ambíguo quando o Worker recebia só o identificador do pavimento. A associação das portas ao #40 por IfcRelContainedInSpatialStructure permite distinguir o piso ocupado. Em `e96b4d4b`, os vãos #165703, #165717 e #165777 continuam incertos. A análise preservou os quatro ambientes e o aviso parcial.

## Reprodução

Na raiz, executar `node packages/ifc/scripts/spaces/audit.mjs` para gerar um JSON de geometria por IFC em `packages/ifc/dist/spaces/audit/`. Para medir a cena, executar `node packages/ifc/scripts/spaces/check-worker.mjs --viewer --batch` e abrir o endereço impresso no Chrome em primeiro plano com movimento reduzido. Usar `--enable-precise-memory-info` no Chrome para medir heap. Repetir o comando de servidor e acrescentar `&profile=editor` ao novo endereço para o segundo perfil. O servidor imprime uma linha SAMPLE por pavimento e encerra com OK ou ERRO. Para explorar a base manualmente, usar `--viewer --interactive` no lugar de `--viewer --batch`.

O lote acima usa o motor compartilhado em uma página isolada. A validação seguinte cobre os componentes Vue com a base.

## I1 nas duas telas · 13/12/2026

Astra ligou o [painel](../../packages/ifc/src/spaces/SpacePanel.vue) às telas do [consumidor](../../apps/sistema-cza/src/views/EditorView.vue) e do [editor](../../apps/editor-cza/src/components/editor/modals/IfcEditor.vue). Cada arquivo publicado fornece seu próprio buffer e revisão local para a análise sob demanda. Selecionar o nível antes de abrir **Ambientes** ou usar o primeiro nível disponível. A área cadastrada permanece independente das estimativas. Um ambiente declarado sem geometria fica na lista sem ações espaciais. A ausência de uma vista interna segura retira a ação Entrar.

O [teste das telas](../../packages/ifc/scripts/spaces/app.mjs) carrega os componentes e os controles reais com Vite. O [adaptador local de teste](../../packages/ifc/scripts/spaces/app-config.mjs) fornece os dados do projeto, transporte local de base.ifc, web-ifc.wasm local e acesso de leitura à câmera. A exportação é interceptada em memória. Nenhum arquivo é enviado ao projeto. O teste não exercita login, armazenamento remoto ou navegação entre rotas.

Repetir a partir da raiz com `node packages/ifc/scripts/spaces/check-worker.mjs --app`. Acrescentar `?profile=customer&png` ao endereço impresso e abrir em Chrome com movimento reduzido. Reiniciar o servidor para `?profile=editor&png`. Trocar `png` por `isolate` ou `xray` para parar na vista correspondente. O servidor encerra após cada resultado.

| Etapa | Resultado observado |
| --- | --- |
| I1.1 | Quatro contornos e quatro linhas em Nível 2 nos dois aplicativos. Ambiente 01, inferred:36:1, ≈ 16,33 m². Testes do painel cobrem vazio, parcial e ações indisponíveis. |
| I1.2 | Enquadrar e voltar. Abrir planta, entrar no 01, passar pela porta #92428 para o 04 (≈ 4,84 m²), voltar duas vezes e recuperar o 01 na planta. O primeiro ensaio mostrou a cobertura. O corte agora usa Y = −0,5588 + 1,20 m e recompõe as bordas na reentrada. |
| I1.3 | Isolar, alternar o tema do consumidor, ativar o raio X do entorno e restaurar. Capturas de referência em Chrome com WebGL por software, 1340 × 960, perspectiva e planta ortográfica. Isolamento em customerisolate.png e raio X em editorxray.png. |
| I1.4 | Chrome 1100 × 800, PNG de 3184 × 2820 no consumidor e de 4000 × 3050 no editor. Pixels transparentes e opacos e pose, orientação e zoom iguais após captura com tolerância 0,001. Capturas da tela depois da exportação em customerpng.png e editorpng.png. Todos esses arquivos locais ficam em packages/ifc/dist/spaces. |

O recorte é visual. A máscara XZ tem até 1024 pixels por lado, com margem de parede de 9 cm e teto visual a 2 cm abaixo do pé-direito estimado (referência de 2,10 m quando indisponível). O raio X usa pontilhado de 20% no entorno. As malhas IFC, a visibilidade individual e as áreas permanecem intactas. A medição no consumidor desativa o recorte contextual. Os ensaios não validam percursos animados sem colisões, toque físico ou a precisão da seleção de elementos ocultos pelo efeito. A validação independente do Neon segue no registro dele.
