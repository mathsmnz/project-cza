# Project CZA

Monorepo da plataforma CZA BIM/IFC: painel administrativo/analítico, editor de catálogos IFC e aplicativo da jornada de personalização do cliente. Desenvolvido com [Turborepo](https://turbo.build/), [Vue 3](https://vuejs.org/), [Vite 7](https://vite.dev/), [TypeScript 5.9](https://www.typescriptlang.org/) e [pnpm workspaces](https://pnpm.io/).

## O que há no repositório

### Apps (`apps/`)

| App | Porta local | Descrição |
| --- | --- | --- |
| **dashboard-cza** | `http://localhost:5173` | Setup inicial do administrador, gestão de usuários/projetos/convites (registro somente por convite no Alpha), analytics de telemetria e painel **ARM** sob demanda. |
| **editor-cza** | `http://localhost:5174` | Editor de catálogos IFC/BIM: upload de modelos IFC/imagens, edição de grupos, opções, combinações, tags/restrições KBRS, validação pré-publicação e estado publicado vs. rascunho local. |
| **sistema-cza** | `http://localhost:5176` | Jornada do cliente: perfil e restrições **KBRS**, **Top 3 Projetos Recomendados** (CBR com pesos configuráveis no backend e destaque dinâmico no formulário), visualização 2D/3D IFC, projetos salvos versionados (cópia local + snapshot periódico + conciliação de conflito) e conclusão idempotente. |

### Pacotes compartilhados (`packages/`)

| Pacote | Descrição |
| --- | --- |
| **@cza/api** | Contratos tipados e clientes Axios compartilhados (autenticação/refresh, projetos, customização, recomendações KBRS/CBR, projetos salvos, telemetria e ARM). |
| **@cza/ifc** | Motor de carregamento, captura, área e visualização IFC/3D baseado em That Open Components, `web-ifc` e `three`. |
| **@cza/ui** | Biblioteca de componentes Vue reutilizáveis e design tokens (`@cza/ui/styles.css`). |

## Pré-requisitos

- **Node.js** 24.x (ver `.nvmrc`; mínimo `>=22`)
- **pnpm** `9.0.0` (ver `packageManager` em `package.json`)
- Backend **`cza_terminal`** rodando em `http://localhost:8080` (ou modo demonstração)

## Instalação

```bash
pnpm install
```

## Variáveis de ambiente

Cada app utiliza:

| Variável | Descrição | Exemplo local |
| --- | --- | --- |
| `VITE_BASE_API_PATH` | URL base da API backend (`cza_terminal`) | `http://localhost:8080` |
| `VITE_DEMO_MODE` | Ativa o modo demonstração em memória (`true` ou `false`; **obrigatório `false` em produção**) | `false` |

### Modo demonstração (sem backend)

Execute `pnpm dev:demo` ou gere o build com `pnpm build:demo`. Os dados vêm de [`packages/api/src/demo/seed.json`](packages/api/src/demo/seed.json) em memória (veja [`packages/api/DEMO.md`](packages/api/DEMO.md)). Em produção (`VITE_DEMO_MODE=false`), dados estáticos de demonstração nunca substituem respostas reais da API.

## Execução local

Subir os três apps em paralelo:

```bash
pnpm --parallel --filter dashboard-cza --filter editor-cza --filter sistema-cza run dev
```

Ou subir um app individual:

```bash
pnpm --filter dashboard-cza run dev   # http://localhost:5173
pnpm --filter editor-cza run dev      # http://localhost:5174
pnpm --filter sistema-cza run dev     # http://localhost:5176
```

### Fluxo rápido de validação local (com `cza_terminal` + PostgreSQL)

1. Acesse `http://localhost:5173/setup` para criar o administrador inicial (bloqueia permanentemente após o primeiro setup).
2. No `dashboard-cza`, crie um projeto e gere convites (compartilhe o link manualmente).
3. No `editor-cza`, cadastre grupos, opções, combinações e tags/restrições KBRS e publique o catálogo.
4. No `sistema-cza`, percorra a jornada do cliente (KBRS → Top 3 Projetos Recomendados → salvamento versionado → validação/conclusão).
5. No `dashboard-cza`, abra o painel **ARM** e execute uma análise sob demanda sobre as sessões persistidas.

## Scripts de verificação e build

Na raiz do repositório:

| Comando | Descrição |
| --- | --- |
| `pnpm -r --if-present run test:unit` | Executa todos os testes unitários Vitest em todos os pacotes e apps. |
| `pnpm -r --if-present run build` | Compila os builds de produção de todos os apps e pacotes. |
| `pnpm -r --if-present run type-check` | Executa verificação de tipos (`vue-tsc`) nos apps. |
| `pnpm --filter @cza/api run check-types` | Executa `tsc --noEmit` no pacote `@cza/api`. |
| `pnpm format` | Formata o código com Prettier. |

### Testes E2E (Cypress em `sistema-cza`)

- `pnpm --filter sistema-cza run test:e2e:dev` — executa [`apps/sistema-cza/cypress/e2e/alpha-acceptance.cy.ts`](apps/sistema-cza/cypress/e2e/alpha-acceptance.cy.ts) contra o servidor de dev.
- `pnpm --filter sistema-cza run test:e2e` — executa contra o build de produção (`preview`).

## Autenticação e segurança no navegador

- Tokens de acesso JWT curtos enviados via `Authorization: Bearer <accessToken>`.
- Refresh tokens opacos em cookie `HttpOnly` (`SameSite=Lax`, `Path=/api/auth/v1`) com `withCredentials: true`, rotação de sessão e proteção CSRF (`X-Requested-With`).
- Rotas protegidas usam `meta: { requiresAuth: true }` com redirecionamento automático para `/login`.

## Documentação relacionada

- `../ALPHA_IMPLEMENTATION_PLAN.md` — escopo e acompanhamento do plano Alpha.
- `../DEPLOYMENT.md` — guia de deploy (Public Hosted e Self-Hosted Enterprise), backup, restore e rollback.
- `../DEPENDENCY_BASELINE_MATRIX.md` — matriz de dependências auditadas.
- [`DESIGN_UNIFICATION.md`](DESIGN_UNIFICATION.md) — rastreamento de unificação visual com `@cza/ui`.

## Licença

Privado. Ver configurações do repositório.
