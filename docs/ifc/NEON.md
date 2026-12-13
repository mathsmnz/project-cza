# Neon · apresentação e navegação

[Plano e protocolo de retomada](../../IFC_NAVIGATION_AND_SPACES_PLAN.md) · [Registro do Astra](ASTRA.md)

## Ficha de retomada

| Campo | Valor atual |
| --- | --- |
| Responsável e estado | Neon · **N1.1 pendente** |
| Última atualização | Ficha inicial de 12/12/2026. Execução ainda não iniciada. |
| Base e último checkpoint concluído | `main` em `41a794b` na preparação do plano. Nenhum checkpoint N concluído. |
| Próxima ação | Conferir se a cópia local contém `packages/ifc/src/camera/cube.ts` e o SVG de `gizmo.ts`. Abrir o [Farroupilha base](../../packages/api/src/demo/assets/farroupilha/base.ifc) no consumidor e registrar câmera, tema e captura. Repetir no editor de arquitetos. |
| Arquivos e alterações parciais | Nenhuma edição desta frente registrada. Na preparação já havia alterações locais em câmera, dimensões, apresentação e testes do pacote IFC. Verificar também os arquivos novos sem commit. |
| Evidência e pendências | A prévia isolada do gizmo já foi inspecionada. Falta verificar a interação com modelo real nos dois aplicativos. |
| Decisões e dependências | N2.1 pode usar o exemplo em L de 14 m² descrito em I1. Aguardar S2.2 para integrar dados reais. |
| Comando ativo, bloqueio ou retorno | Nenhum registrado. |
| Próximo checkpoint | N1.2 após registrar as duas referências de N1.1. |

Para testes visuais, guardar variante, aplicativo, tamanho da janela, dispositivo, tema, projeção, posição e alvo de câmera, sequência de interação e resultado. Distinguir toque emulado de dispositivo físico.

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
pnpm --filter sistema-cza test:unit
pnpm --filter sistema-cza type-check
pnpm --filter editor-cza test:unit
pnpm --filter editor-cza type-check
```

Executar apenas as verificações pertinentes ao trecho alterado durante a iteração. Em I1.4, incluir os dois aplicativos.
