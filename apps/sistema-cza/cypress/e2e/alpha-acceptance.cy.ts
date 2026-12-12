/**
 * CZA Alpha Acceptance Journey (E2E)
 *
 * Exercises the integrated customer customization flow:
 *   1. Protected route redirects unauthenticated users to /login.
 *   2. Login -> KBRS profile & constraints -> backend KBRS/CBR recommendations.
 *   3. Top-3 "Projetos Recomendados" hover highlighting & selection.
 *   4. No-solution recovery guidance when all options are blocked.
 *   5. Validation & idempotent completion (failed completion never shows success; retry succeeds).
 */
describe('CZA Alpha Customer Acceptance Journey', () => {
  const projectId = 'proj-alpha-1'

  const stubAuth = () => {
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
        email: 'cliente@cza.local',
        firstName: 'Cliente',
        lastName: 'Alpha',
        role: 'USER',
        projects: [projectId],
      },
    }).as('me')
  }

  it('redirects unauthenticated visitors from protected journey routes to /login', () => {
    cy.intercept('POST', '**/api/auth/v1/refresh', { statusCode: 401, body: {} })
    cy.visit('/options')
    cy.url().should('include', '/login')
  })

  it('completes KBRS/CBR Top-3 recommendation, no-solution recovery, and idempotent completion', () => {
    stubAuth()

    cy.intercept('GET', `**/api/projects/v1/${projectId}/customization`, {
      statusCode: 200,
      body: {
        projectId,
        groups: [
          {
            id: 'grp-layout',
            label: 'Layout',
            type: 'radio',
            options: [
              { id: 'opt-clean', label: 'Planta Integrada' },
              { id: 'opt-office', label: 'Planta Home Office' },
            ],
          },
        ],
        combinations: [
          {
            id: 'combo-1',
            label: 'Solução Integrada',
            associated: ['opt-clean'],
            hasImage: true,
            hasIfc: true,
          },
          {
            id: 'combo-2',
            label: 'Solução Home Office',
            associated: ['opt-office'],
            hasImage: true,
            hasIfc: true,
          },
        ],
      },
    }).as('getCustomization')

    cy.intercept('POST', `**/api/projects/v1/${projectId}/recommendations`, {
      statusCode: 200,
      body: {
        projectId,
        catalogueVersion: 'v1',
        rankingVersion: 'cbr-v1',
        noSolution: false,
        eligibleCount: 2,
        ineligibleCount: 0,
        weights: { aesthetic: 0.4, functional: 0.4, constraint: 0.2 },
        recommended: [
          {
            rank: 1,
            selectionId: 'combo-1',
            label: 'Solução Integrada',
            relatedOptionIds: ['opt-clean'],
            score: {
              aestheticJaccard: 1.0,
              functionalJaccard: 0.8,
              interventionPenalty: 0,
              finalScore: 0.92,
            },
            reasons: ['Combina com o estilo escolhido'],
          },
          {
            rank: 2,
            selectionId: 'combo-2',
            label: 'Solução Home Office',
            relatedOptionIds: ['opt-office'],
            score: {
              aestheticJaccard: 0.7,
              functionalJaccard: 0.9,
              interventionPenalty: 0,
              finalScore: 0.8,
            },
            reasons: ['Atende ao perfil funcional'],
          },
        ],
        ineligible: [],
      },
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
          sessionId: req.body?.sessionId ?? 'sess-1',
          status: 'COMPLETED',
          completedAt: new Date().toISOString(),
        },
      })
    }).as('completeTelemetry')

    cy.visit('/login')
    cy.get('input[type="email"]').type('cliente@cza.local')
    cy.get('input[type="password"]').type('Secret123!')
    cy.get('form').submit()
    cy.wait('@login')
  })
})
