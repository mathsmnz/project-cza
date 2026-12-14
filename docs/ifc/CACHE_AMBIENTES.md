# Ambientes por IFC

## Como usar

1. No editor de arquitetos, abra o IFC base ou uma variante e expanda **Ambientes**.
2. Selecione um ambiente na lista ou na planta. Em **Nome do ambiente**, informe até 80 caracteres. Limpar o campo restaura o nome do IFC ou a identificação automática, como “Ambiente 01”.
3. Para um modelo já vinculado, use **Salvar ambientes**. O editor calcula os pavimentos pendentes e grava os dados de todos os níveis juntos. É possível gerar o cache sem renomear nada.
4. Para uma importação local, use **Salvar IFC**. O editor envia o modelo e depois salva os ambientes, mesmo que o painel esteja fechado. Se só a segunda etapa falhar, tente **Salvar ambientes** novamente. Os nomes em edição ficam disponíveis enquanto o modelo permanecer aberto.

Na próxima abertura do modelo no sistema do consumidor, o painel consulta os dados salvos. Os nomes aparecem na lista, na planta e nos destinos das portas. O consumidor pode navegar pelos ambientes sem iniciar uma nova análise quando o cache está disponível. As áreas estimadas continuam marcadas com ≈. O cálculo da área total da configuração é independente.

## Sugestões no primeiro importe

Ao abrir **Ambientes** ou salvar um IFC sem cache, o editor mantém o nome declarado em `IfcSpace` (primeiro `LongName`, depois `Name`). Quando falta o nome, o Worker procura objetos pelo tipo e pela descrição. Para associar um objeto, verifica se o centro da sua geometria está dentro do contorno, fora dos vazios e na altura do ambiente. Portões de garagem são identificados pelas portas associadas ao recinto. A análise considera combinações como sofá, fogão e lavadora em um espaço integrado.

Quando os objetos são insuficientes, o editor consulta os caches dos outros IFCs do projeto por `GET /api/files/v1/{projectId}/spaces/archives`. A consulta usa até 32 conteúdos distintos, em grupos de quatro. O editor elimina o hash atual e as duplicatas, ajusta as origens e compara os centros das caixas envolventes, cotas de piso, áreas e dimensões. Os limites iniciais são 40 cm no plano, 20 cm de cota, 10% de área e 15% de largura e profundidade. Para uma única referência, o limite no plano cai para 8 cm e as diferenças de área e dimensões para 2%. Se os nomes divergirem, o editor mantém a identificação neutra. Uma referência de garagem requer também indício de carro ou portão no IFC atual.

O painel mostra a origem da sugestão. **Confirmar sugestão** ou digitar outro nome torna o valor uma escolha do arquiteto ao salvar. Limpar o campo descarta a sugestão. Uma sugestão salva sem confirmação aparece no consumidor, mas não serve de referência para outros IFCs. Somente nomes do arquiteto ou nomes declarados são reutilizados. Um cache válido do próprio modelo tem prioridade e não é recalculado. Se o serviço de listagem não estiver disponível, a leitura dos objetos continua funcionando.

O [teste com os 17 IFCs](../../packages/ifc/tests/spaces-inference.spec.mjs) omite o hash do modelo avaliado a cada rodada. Das 86 regiões, 74 coincidiram com a revisão por objetos e 10 por semelhança. Permaneceram sem sugestão a área integrada de ALR01 e o cômodo lateral de AFI01. Os projetos compartilham a mesma base arquitetônica. O resultado não mede o desempenho em famílias de projetos diferentes.

## Ensaio com apenas uma referência na série 0001

Na pasta local de prefixo `cb2c54d4`, a planta e os objetos de `base.ifc` orientaram quatro nomes manuais no nível 112. As áreas estimadas foram 14,87 m² para sala e cozinha, 9,25 m² para o quarto de casal, 7,29 m² para o quarto de solteiro e 3,16 m² para o banheiro. O nível 116 ficou vazio. A mesma série está repetida na pasta `f1aa84ba`. Os arquivos de resultados das duas execuções coincidiram byte a byte. As cópias não entraram na contagem.

O [ensaio](../../packages/ifc/scripts/spaces/audit-series.mjs) processou os 13 IFCs restantes sem realimentar o cache. A geometria foi a mesma em todas as rodadas. A comparação usa os contornos reconhecidos. Um ambiente que ficou sem contorno não entra no denominador.

| Entrada | Sugestões entre as 58 regiões | Observação |
| --- | ---: | --- |
| Apenas o cache da base | 42 | 37 coincidiram com os objetos e 5 sugeriram o nome mais completo “Sala e cozinha”. |
| Apenas objetos | 53 | As 13 salas integradas receberam o nome incompleto “Cozinha”. |
| Objetos e cache, regra atual | 53 | Nenhum nome mudou, pois os objetos tiveram prioridade nos 42 casos em comum. |
| Objetos e cache, simulando a leitura de `Sofa2` como `Sofa` | 53 | As 13 salas integradas passaram a “Sala e cozinha”. A simulação altera somente a leitura do rótulo em memória. |

As regiões sem sugestão foram as de 2,27 m² em `1b807d7a`, 11,18 m² em `25ed4c2a`, 6,17 m² em `53e127e1` e 7,79 e 2,30 m² em `f5bbfa54`. Em `6c61bd15` a cama de casal ficou fora dos quatro contornos. Essa falha de segmentação precede a atribuição do nome. Em `6c61bd15` e `e01be9e0` há dois ambientes com o mesmo nome “Quarto de solteiro”.

Para repetir, em `packages/ifc`, execute o comando abaixo. O script confere o SHA-256 da base e usa somente a referência manual reconstruída em memória. Os resultados e o JSON da base são gravados em `dist/spaces/series-0001`. O script não grava no diretório do projeto.

```powershell
node scripts/spaces/audit-series.mjs ../../../cza_terminal/upload-dir/cb2c54d4-bc37-4d13-8b8c-783577a9af02
```

## Armazenamento e validade

O editor usa a API de arquivos do projeto. O JSON fica ao lado do IFC, com o nome `<modelo>.spaces-v1-<sha256>.json`. A edição de nomes não altera o IFC. A chave usa o nome do modelo no projeto, a versão do algoritmo e o SHA-256 dos bytes do arquivo. A geração do hash usa Web Crypto em HTTPS ou localhost.

O arquivo guarda os resultados por pavimento, incluindo contornos, áreas, altura e volume quando disponíveis, vínculos entre ambientes, vistas e avisos. Os nomes personalizados são indexados pelo par de identificadores do pavimento e do ambiente. Cada gravação substitui o JSON inteiro. Edições simultâneas não são mescladas.

Trocar o conteúdo do IFC cria outra chave, mesmo ao reutilizar o nome do arquivo. Os nomes da versão anterior permanecem associados àquela versão. Em projetos antigos, abra cada IFC no editor e use **Salvar ambientes** para preparar o cache.

Se o cache estiver ausente, incompatível ou inacessível, o painel calcula localmente os níveis consultados. O editor espera uma leitura bem-sucedida ou uma resposta 404 antes de publicar. Um cache incompleto pode ser salvo novamente para preencher os níveis ausentes. No modo de demonstração em memória (`VITE_DEMO_MODE`), os arquivos enviados duram apenas durante a sessão do aplicativo.

## Farroupilha

O demo inclui 86 ambientes nos 17 IFCs, com um cache para a base e outro para cada uma das 16 ampliações. Os nomes são editáveis. Como não há `IfcSpace` nesses modelos, a revisão considerou as plantas, o mobiliário, as instalações, as portas e a descrição da ampliação. As medidas mantêm a origem estimada.

| Modelos | Critério |
| --- | --- |
| Todos | A disposição das camas e as plantas distinguem o quarto de casal do quarto de solteiro. A sala e a cozinha compartilham um contorno. |
| AFG, ALC01, ALI01, ALI02, AFIC01, AFIC02, AFCC01, AFCC02, AFPI | A lavadora está na região da garagem. A área indicada corresponde ao conjunto. |
| AFI01 | A lavadora fica no cômodo lateral. O projeto não estabelece uso como garagem. |
| ALR01 e ALR02 | A área de serviço está integrada à sala e à cozinha. ALR02 conserva o aviso de três vãos incertos. |
| AP, ALP01, ALP02, ALI01, ALI02, AFCC01, AFCC02, AFPI | A descrição e os objetos não definem o uso do anexo. O nome adotado foi “Cômodo dos fundos”. |

Em AFCC01 e AFCC02, as ilustrações PNG mostram a ampliação do dormitório na configuração oposta à dos IFCs. Prevaleceu o IFC. O quarto de solteiro tem cerca de 7,80 m² em AFCC01 e 11,60 m² em AFCC02. Em ALC01, o primeiro nível é uma referência vazia e o segundo contém os cinco ambientes.

Para reproduzir os arquivos do demo, execute `node scripts/spaces/farroupilha.mjs` em `packages/ifc`. O [gerador](../../packages/ifc/scripts/spaces/farroupilha.mjs) confere os hashes, o pavimento, os identificadores e as áreas antes de atualizar os JSONs e o catálogo do demo. Revise os nomes ao substituir os modelos ou mudar a segmentação. O comando não publica arquivos no servidor.

## Verificação local

Em `packages/ifc`, rode `node scripts/spaces/check-worker.mjs --app` e acrescente `?profile=editor&cache` ao endereço exibido. O ensaio nomeia um ambiente no editor, abre o consumidor, confere a área e o destino da porta e verifica se o painel iniciou algum Worker. Ele usa um IFC do Farroupilha e simula o armazenamento sem escrever no backend.

Veja também a [validação da detecção de ambientes](VALIDACAO_AMBIENTES.md).
