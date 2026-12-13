# Astra via Codex · geometria e ambientes

[Plano e protocolo de retomada](../../IFC_NAVIGATION_AND_SPACES_PLAN.md) · [Registro do Neon](NEON.md)

## Ficha de retomada

| Campo | Valor atual |
| --- | --- |
| Responsável e estado | Astra via Codex · **S1.1 pendente** |
| Última atualização | Ficha inicial de 12/12/2026. Execução ainda não iniciada. |
| Base e último checkpoint concluído | `main` em `41a794b` na preparação do plano. Nenhum checkpoint S concluído. |
| Próxima ação | Verificar o carregamento de [Farroupilha base](../../packages/api/src/demo/assets/farroupilha/base.ifc) e as transformações por instância. Criar a entrada do laboratório e registrar como reproduzir a extração do piso em metros. |
| Arquivos e alterações parciais | Laboratório e `packages/ifc/src/spaces/` ainda não criados na preparação. Preservar as mudanças locais do gizmo e shading. |
| Evidência e pendências | Inspeção textual prévia de 17 IFC sem `IfcSpace`. A base tem 16 paredes, 8 lajes, 5 portas, 5 janelas, 12 aberturas e 10 preenchimentos. Falta validar a geometria carregada. |
| Decisões e dependências | Primeiro corte a 1,20 m acima do piso confirmado. Y vertical e XZ em metros. Começar com operações 2D. Reservar a decisão de CSG para S3.3. |
| Comando ativo, bloqueio ou retorno | Nenhum registrado. |
| Próximo checkpoint | S1.2 após documentar a extração e o comando de abertura de S1.1. |

Para cada ensaio, registrar arquivo ou hash, pavimento, elevação do piso, altura relativa do corte, unidades, tolerâncias, versão do algoritmo, resultado esperado e observado. Conservar o menor exemplo que reproduz uma falha. Para análises em lote, registrar cada variante concluída e a próxima pendente. Reutilizar resultados somente quando entrada, parâmetros e versão coincidirem.

## Como atualizar

Substituir os campos da ficha acima a cada avanço. Manter o histórico abaixo. Antes de uma pausa, registrar qualquer comando ainda em execução, como consultar o resultado e o próximo teste. Se o processo for interrompido, conferir primeiro o que ficou no disco. Usar caminhos relativos ao repositório para indicar evidências disponíveis às duas frentes. Se a evidência for local, registrar também como reproduzi-la.

## Histórico

| Data e hora de São Paulo | ID e estado | Revisão e arquivos | Verificação e resultado | Próxima ação ou repasse |
| --- | --- | --- | --- | --- |

## Comandos a partir da raiz

```sh
git status --short --branch
git rev-parse --short HEAD
git diff --stat
git diff --cached --stat
pnpm --filter @cza/ifc test:unit
pnpm --filter @cza/ifc check-types
node packages/ifc/scripts/verify-consumers.mjs
```

Rodar a verificação dos consumidores na integração do pacote. Antes de iniciar, registrar o comando ativo para que a sessão seguinte consiga distinguir uma execução incompleta de um teste concluído.
