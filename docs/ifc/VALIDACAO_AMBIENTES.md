# Validação da detecção de ambientes

13/12/2026 · [Plano de navegação e ambientes](../../IFC_NAVIGATION_AND_SPACES_PLAN.md)

## Escopo e resultados

O ensaio leu os IFCs em `cza_terminal/upload-dir` sem alterar o backend. Os 63 arquivos das cinco pastas representam 31 modelos distintos por SHA-256. Os 17 modelos do demo Farroupilha incluído no aplicativo já existem nesse conjunto. O **Projeto DEMO** do backend é o de prefixo `13a2f909`, com uma base e 13 variantes.

| Conjunto | IFCs distintos | Níveis consultados | Ambientes | Vistas internas | Níveis parciais |
| --- | ---: | ---: | ---: | ---: | ---: |
| Backend completo | 31 | 46 | 148 | 148 | 5 |
| Apenas Projeto DEMO, já incluído acima | 14 | 27 | 62 | 62 | 4 |
| [AC20-FZK-Haus, IFC4](https://github.com/ibpsa/project1-wp-2-2-bim/blob/master/IFC_Files/MISC/AC20-FZK-Haus.ifc) | 1 | 2 | 7 | 7 | 0 |
| [Duplex, IFC2X3](https://github.com/andyward/XBimDemo/blob/master/Xbim.TestApp/Duplex_A_20110907.ifc) | 1 | 4 | 21 | 20 | 2 |

Os 31 modelos do backend não declaram IfcSpace. As contagens são inferências geométricas por arquivo, sem uma contagem de referência independente para cada variante. A auditoria usa a mesma seleção de piso do Worker, verifica se cada vista interna começa dentro do contorno e se as ligações internas têm retorno pela mesma porta. Resultado parcial conserva ambientes e indica incerteza. Um nível sem recintos pode estar correto, como o nível de referência acima do piso ocupado.

## Projeto DEMO

As variantes declaram milímetros no IfcProject. O leitor anterior exigia metros sem prefixo. A correção consulta a unidade atribuída ao projeto e converte a elevação declarada. As malhas já vêm em metros do web-ifc. O Nível 1 contém as portas e o piso ocupado das 13 variantes. O Nível 2, a 4 m, não retornou ambientes. A base é outro IFC e tem apenas um nível.

| Arquivo ou prefixo | Ambientes | Observação |
| --- | ---: | --- |
| base.ifc | 4 | Sem aviso |
| 1b807d7a | 5 | Vão #429 sem preenchimento identificado |
| 25ed4c2a | 5 | Vão #437 sem preenchimento identificado |
| 53e127e1 | 5 | Sem aviso |
| 5bcfec58 | 4 | Sem aviso |
| 6c61bd15 | 4 | Sem aviso |
| 8477ef0d | 4 | Sem aviso |
| 9303a397 | 4 | Sem aviso |
| caf2cf33 | 4 | Vão #434 incerto e lados da porta #278336 inconclusivos |
| d9ff2ae3 | 4 | A parede #329 cobre a face ausente da #364. A seção recuperou o recinto de 21,30 m² e as ligações pelas portas. |
| df6de903 | 4 | Lados da porta #322635 inconclusivos |
| e01be9e0 | 5 | Sem aviso |
| ee3ed5a3 | 4 | Sem aviso |
| f5bbfa54 | 6 | Sem aviso |

Em `d9ff2ae3` a conferência incluiu a planta PNG do backend. A reconstrução só reutiliza uma borda coincidente quando a outra parede cobre toda a face ausente. O teste de regressão deixa a seção aberta quando falta um centímetro dessa cobertura. Fora do Projeto DEMO permanece o caso parcial já conhecido de Farroupilha `e96b4d4b` com três vãos incertos.

## Modelos públicos e navegador

O Haus retornou seis espaços no térreo e um no andar superior. No Duplex foram dez por andar habitado, nenhum na fundação e um IfcSpace denominado Roof pelo autor, sem vista interna. Os dois andares habitados mantêm avisos de vãos ou passagens. A abertura desse arquivo revelou malhas sem índice espacial durante a preparação dos cortes. A preparação agora cria o índice quando necessário antes de registrar a malha.

No Chrome local, os componentes do editor e do consumidor usaram o Worker e os arquivos reais com transporte local de teste. Conferidos `1b807d7a`, `d9ff2ae3`, Haus, Duplex e `8cbe831d`. Neste último, o painel passou do nível de corte vazio ao piso com cinco ambientes. A navegação automática só avança quando nenhum nível foi escolhido e a resposta está vazia sem avisos. As verificações não cobrem autenticação nem implantação em produção.

## Repetição

Com Node 24 e as dependências instaladas, executar em `packages/ifc`. Os arquivos externos ficam em `dist`, fora do versionamento.

```powershell
New-Item -ItemType Directory -Force -Path dist/spaces/public-ifc
curl.exe -fLsS https://raw.githubusercontent.com/andyward/XBimDemo/master/Xbim.TestApp/Duplex_A_20110907.ifc -o dist/spaces/public-ifc/Duplex.ifc
curl.exe -fLsS https://raw.githubusercontent.com/ibpsa/project1-wp-2-2-bim/master/IFC_Files/MISC/AC20-FZK-Haus.ifc -o dist/spaces/public-ifc/Haus.ifc
node scripts/spaces/audit-storeys.mjs ../../../cza_terminal/upload-dir ../api/src/demo/assets/farroupilha dist/spaces/public-ifc
```

O [script](../../packages/ifc/scripts/spaces/audit-storeys.mjs) aceita também caminhos individuais. O arquivo local `dist/spaces/storeys.json` registra os hashes, os nomes dos arquivos, as áreas, a origem dos recintos e os avisos por pavimento. Prefixos SHA-256 desta execução para Duplex e Haus, respectivamente, `b347a2c8aa8f` e `ea6f04eaf92f`.

Para conferir um IFC no Chrome, executar `node scripts/spaces/check-worker.mjs --app --ifc=dist/spaces/public-ifc/Haus.ifc` e acrescentar `?profile=editor&sample&count=6` à URL impressa. Para o consumidor, usar `profile=customer`. O parâmetro opcional `count` verifica a quantidade no primeiro pavimento exibido.
