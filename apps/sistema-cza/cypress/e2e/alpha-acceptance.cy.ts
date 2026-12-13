/**
 * CZA Alpha Customer Acceptance Journey (Cypress E2E)
 *
 * Exercises the full customer journey against the real frontend API contracts:
 *   1. Unauthenticated access to /options redirects to /login.
 *   2. Login -> /preflight -> /options (GET /api/projects/v1/{id}/selections +
 *      POST /api/projects/v1/{id}/recommendations) -> Top Recommended selection ->
 *      autosave (POST /api/projects/v1/{id}/designs) -> /validation ->
 *      failed completion (503) never succeeds -> retry (200) -> /editor.
 *   3. No-solution KBRS recovery banner -> relax adjustable limits -> recommendations restored.
 */
describe('CZA Alpha Customer Acceptance Journey', () => {
  const projectId = 'proj-alpha-1'
  // Real SHA-256 hex of "ALC01" matching dataStore.computeSelectionId("ALC01")
  const selectionId = '8cbe831d4b3b38b281ed5a57c5e1b3b98dfbcb74f16308a52db47b51f20f9375'

  // Minimal valid 1x1 transparent PNG so <img> loads cleanly in headless browsers
  const pngBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

  const projectPayload = {
    id: projectId,
    name: 'Farroupilha',
    description: 'Projeto Farroupilha para teste de aceite Alpha.',
    baseCost: 105569.52,
    baseValue: 1806.46,
    baseArea: 58.44,
    baseResidents: 4,
    baseIfcFileId: 'base.ifc',
  }

  const selectionsPayload = {
    id: 'schema-alpha-1',
    projectId,
    label: 'Farroupilha',
    groups: [
      {
        id: 'C',
        label: 'Adicionar Garagem',
        combos: [
          {
            id: 'e9mdpx5jr',
            label: 'Para a Lateral',
            associated: 'ALC01',
            compat: [],
          },
        ],
        tags: ['farroupilha-garagem'],
      },
    ],
    selections: [
      {
        id: selectionId,
        label: 'ALC01 - AMPLIAÇÃO LATERAL CENTRAL',
        description: 'Ampliação de garagem lateral respeitando alinhamento.',
        relatedCombos: ['ALC01'],
        relatedGroups: ['C'],
        tags: ['farroupilha-garagem'],
        cost: 120000,
        area: 72.5,
        hasImage: true,
        hasIfc: true,
        constraints: {
          requiresSpaceFront: false,
          requiresSpaceSide: true,
          requiresSpaceBack: false,
          requiresVehicle: true,
        },
      },
    ],
  }

  const recommendationsPayload = {
    projectId,
    catalogueVersion: 'v1',
    rankingVersion: 'cbr-jaccard-v1',
    noSolution: false,
    eligibleCount: 1,
    ineligibleCount: 0,
    recoveryHints: [],
    weights: {
      aestheticWeight: 0.45,
      functionalWeight: 0.45,
      interventionPenalty: 0.1,
      interventionAcceptanceBonus: 0.1,
    },
    recommended: [
      {
        rank: 1,
        selectionId,
        label: 'ALC01 - AMPLIAÇÃO LATERAL CENTRAL',
        relatedGroups: ['C'],
        relatedCombos: ['ALC01'],
        totalCost: 120000,
        deltaCost: 14430.48,
        totalArea: 72.5,
        explanation: 'Combina com o perfil funcional escolhido.',
        score: {
          aestheticJaccard: 0.8,
          functionalJaccard: 1.0,
          interventionPenalty: 0,
          finalScore: 0.9,
        },
      },
    ],
    ineligible: [],
  }

  const stubBaseApi = () => {
    cy.intercept('POST', '**/api/auth/v1/login', {
      statusCode: 200,
      body: { accessToken: 'test-access-token', expiresIn: 900 },
    }).as('login')

    cy.intercept('POST', '**/api/auth/v1/refresh', {
      statusCode: 200,
      body: { accessToken: 'test-access-token', expiresIn: 900 },
    }).as('refresh')

    cy.intercept('GET', '**/api/users/v1/me', {
      statusCode: 200,
      body: {
        id: 'user-customer-1',
        username: 'cliente',
        email: 'cliente@cza.local',
        name: 'Cliente',
        lastName: 'Alpha',
        role: 'USER',
      },
    }).as('me')

    cy.intercept('GET', '**/api/projects/v1*', {
      statusCode: 200,
      body: { content: [projectPayload], totalElements: 1 },
    }).as('projects')

    cy.intercept('GET', `**/api/projects/v1/${projectId}/selections`, {
      statusCode: 200,
      body: selectionsPayload,
    }).as('getSelections')

    cy.intercept('GET', '**/api/tags/v1/**', {
      statusCode: 200,
      body: [],
    })

    cy.intercept('POST', `**/api/projects/v1/${projectId}/designs`, {
      statusCode: 200,
      body: {
        id: 'design-1',
        projectId,
        name: 'Farroupilha - Minha Customização',
        status: 'DRAFT',
        version: 1,
        selectionId,
        selectedGroups: ['C'],
        selectedCombos: ['ALC01'],
        updatedAt: new Date().toISOString(),
      },
    }).as('autosaveDesign')

    cy.intercept('POST', '**/api/telemetry/v1', {
      statusCode: 200,
      body: { status: 'CUSTOMIZING' },
    })

    cy.intercept('GET', `**/api/files/v1/serve/${projectId}/*`, (req) => {
      req.reply({
        statusCode: 200,
        headers: { 'content-type': 'image/png' },
        body: Cypress.Buffer.from(pngBase64, 'base64'),
      })
    }).as('serveAsset')
  }

  it('redirects unauthenticated visitors from protected routes to /login', () => {
    cy.intercept('POST', '**/api/auth/v1/refresh', { statusCode: 401, body: {} })
    cy.visit('/options')
    cy.url().should('include', '/login')
  })

  it('completes login -> preflight -> KBRS/CBR Top recommendation -> validation -> retry -> completion', () => {
    stubBaseApi()

    cy.intercept('POST', `**/api/projects/v1/${projectId}/recommendations`, {
      statusCode: 200,
      body: recommendationsPayload,
    }).as('recommendations')

    let completeAttempts = 0
    cy.intercept('POST', '**/api/telemetry/v1/complete', (req) => {
      completeAttempts += 1
      if (completeAttempts === 1) {
        req.reply({ statusCode: 503, body: { code: 'TEMPORARY_FAILURE' } })
        return
      }
      req.reply({
        statusCode: 200,
        body: {
          sessionId: req.body?.sessionId ?? 'sess-alpha-1',
          status: 'VALIDATED',
          completedAt: new Date().toISOString(),
        },
      })
    }).as('completeTelemetry')

    cy.visit('/login')
    cy.get('input[type="email"]').type('cliente@cza.local')
    cy.get('input[type="password"]').type('Secret123!')
    cy.get('form').submit()
    cy.wait('@login')

    cy.url().should('include', '/preflight')
    cy.wait('@getSelections')
    cy.contains('a', 'Avançar').click()

    cy.url().should('include', '/options')
    cy.wait('@recommendations')
    cy.contains('Projetos Recomendados (Top 1)').should('be.visible')
    cy.contains('button', 'ALC01 - AMPLIAÇÃO LATERAL CENTRAL').click()

    cy.contains('button', 'Prosseguir').should('not.be.disabled').click()
    cy.url().should('include', '/validation')
    cy.contains('Validação do Projeto').should('be.visible')

    // First attempt fails (503): must NOT navigate and must show retry
    cy.contains('button', 'Validar e Ver 3D').click()
    cy.wait('@completeTelemetry')
    cy.contains('Não foi possível confirmar no servidor').should('be.visible')
    cy.url().should('include', '/validation')

    // Second attempt succeeds (200): navigates to /editor
    cy.contains('button', 'Tentar novamente').click()
    cy.wait('@completeTelemetry')
    cy.url().should('include', '/editor')
  })

  it('shows no-solution KBRS recovery guidance and restores recommendations when limits are relaxed', () => {
    stubBaseApi()

    let callCount = 0
    cy.intercept('POST', `**/api/projects/v1/${projectId}/recommendations`, (req) => {
      callCount += 1
      if (callCount === 1) {
        req.reply({
          statusCode: 200,
          body: {
            ...recommendationsPayload,
            noSolution: true,
            eligibleCount: 0,
            ineligibleCount: 1,
            recommended: [],
            recoveryHints: ['Aumente o orçamento máximo para liberar opções compatíveis.'],
          },
        })
        return
      }
      req.reply({ statusCode: 200, body: recommendationsPayload })
    }).as('recommendationsRecovery')

    cy.visit('/login')
    cy.get('input[type="email"]').type('cliente@cza.local')
    cy.get('input[type="password"]').type('Secret123!')
    cy.get('form').submit()
    cy.wait('@login')

    cy.contains('a', 'Avançar').click()
    cy.wait('@recommendationsRecovery')
    cy.contains('Nenhuma alternativa atende a todos os limites atuais.').should('be.visible')
    cy.contains('button', 'Remover limites ajustáveis (orçamento/área)').click()
    cy.wait('@recommendationsRecovery')
    cy.contains('Projetos Recomendados (Top 1)').should('be.visible')
  })
})
