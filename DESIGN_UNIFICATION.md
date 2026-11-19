# CZA design unification tracker

Editor scope update — 2026-11-18: the user explicitly brought both editors into scope for shared-code unification. See [the editor migration plan](EDITOR_UNIFICATION_PLAN.md) and [baseline MVC/UI map](EDITOR_UNIFICATION_MAP.md). Step 1 migrates the configuration IFC dialog to `@cza/ifc`; the customer editor migration and editor visual redesign are later steps. Earlier exclusion statements below describe the completed rollout's historical scope, not a prohibition on this newly authorized work. Its outstanding visual acceptance checks are not marked complete by this extraction.

Editor implementation update — 2026-11-19: Steps 1 and 2 are implemented. Both viewers use `@cza/ifc`, both duplicated engines are removed, and production module graphs verify optional capability boundaries. Forty tests and both app builds/type-checks pass. Step 3 visual unification and real-browser parity acceptance remain open; see the editor plan for details.

Editor presentation update — 2026-11-19: Step 3 implementation now consumes shared viewer layout/level controls, dialogs, fields, buttons, feedback and headers. Configuration retains authoring panels and customer retains viewing actions. Toolbar wrapping, native project selection, visible card actions and responsive viewer sizing are implemented. The editor plan records 52 passing presentation/app tests and successful production graph checks. Real-browser visual, focus and authenticated acceptance remains open; historical editor-preservation checks below are superseded by this authorized migration.

Started: 2026-11-09  
Working branch: `design/unify-design-language`  
Status: Phase 6 code review and automated verification completed; visual, authenticated, and remaining keyboard reviews are still open.

## Goal

Unify the three frontend apps around the visual language of `sistema-cza`: white surfaces, neutral grays, black accents, clear borders, strong typography, and architectural imagery. Preserve the dashboard's administrative layouts and the configuration app's task-oriented layouts. Use one design language with appropriate density for each task.

This file tracks implementation and verification separately. Check an implementation item when its code is complete; check a review item only after the stated review has occurred. Update this tracker with each completed slice.

## Scope and constraints

- Work in `project-cza`, not the archived or demo copies under `TCC`.
- Preserve existing uncommitted work and business logic unrelated to this redesign.
- Treat this as a monorepo-wide design system. If a component, token, style, or interaction pattern can be reused across apps, implement it in a shared workspace package and consume it from the apps instead of maintaining app-local copies. Keep only app-specific business logic and composition local.
- Sharing does not require immediate adoption on every screen. Export opt-in components and styles so eligible screens can migrate incrementally without changing either excluded editor screen.
- Do not push Git changes without explicit authorization.
- Keep these screens unchanged until the user explicitly brings them into scope:
  - `apps/sistema-cza/src/views/EditorView.vue`
  - `apps/editor-cza/src/views/EditorView.vue`
- The exclusion includes indirect visual changes through global CSS, shared components, navigation, fonts, or layout ancestors. Scope new styling to eligible screens or preserve the existing editor appearance explicitly.
- Do not interpret this plan as authorization to redesign either excluded screen later.
- Small interaction fixes needed by the redesigned UI may accompany a slice. Record them here; keep unrelated feature work separate.

## Design direction

| Element | Target |
| --- | --- |
| Surfaces | White content surfaces and subtle neutral page backgrounds; remove unnecessary gradients. |
| Borders and elevation | Preserve the older 2px dark outlines for headers, cards, fields, and major dividers; retain the newer spacing. Inner table rules remain quieter. Restrained shadows distinguish floating elements and dialogs. |
| Typography | Shared type scale; expressive landing-page titles and compact working-screen headings. |
| Colors | Black primary actions, neutral secondary actions, semantic error/success colors. Any additional accent requires a deliberate design decision. |
| Spacing | Consistent spacing scale, control heights, content widths, and responsive gutters. |
| Controls | Consistent buttons, fields, selects, tabs, tables, pagination, dialogs, and notifications. |
| Interaction states | Visible keyboard focus, hover, disabled, loading, empty, error, and success states. |
| Density | Spacious customer journey; compact, readable administration and configuration tools. |
| Navigation | Consistent branding, project/account controls, and task-specific navigation, subject to editor exclusions. |
| Copy | Consistent terminology and language within each flow; Projects pilot uses Portuguese labels. |

## Phase 1 — Projects pilot

Use `/dashboard/projects` to establish patterns before extending them across the apps.

- [x] Create and switch to `design/unify-design-language` from `main`.
- [x] Map routes, page views, embedded panels, and dialogs across the three apps.
- [x] Apply neutral dashboard background and clearer page typography.
- [x] Simplify the Projects table; place the ID under the project name.
- [x] Remove the placeholder assets tab and unused bulk-selection controls.
- [x] Replace the nonfunctional Projects header search with explicitly labeled current-page search.
- [x] Add project pagination and a loading state.
- [x] Align create/edit/delete project dialogs with neutral styling, larger controls, and clearer focus treatment.
- [x] Fix the edit dialog callback handling so failed saves release the loading state.
- [x] Run dashboard type-check and production build successfully.
- [x] Run `git diff --check` successfully.
- [ ] Review the rendered Projects page at desktop, tablet, and mobile sizes.
- [ ] Review populated, empty, filtered-empty, and loading states.
- [ ] Verify search and page transitions with representative data.
- [ ] Verify create/edit/delete flows in a safe test environment, including failed requests and repeated submission.
- [ ] Review keyboard navigation, focus visibility, dialog focus behavior, and accessible labels.
- [ ] Review the dashboard shell changes on its other routes.
- [ ] Review visual direction with the user before broad rollout.

Implementation files for this slice:

- `apps/dashboard-cza/src/views/DashboardView.vue`
- `apps/dashboard-cza/src/components/dashboard/DashboardHeader.vue`
- `apps/dashboard-cza/src/components/dashboard/projects/ProjectsPanel.vue`
- `apps/dashboard-cza/src/components/dashboard/projects/ProjectsTable.vue`
- `apps/dashboard-cza/src/components/dashboard/modals/project/EditProject.vue`
- `apps/dashboard-cza/src/components/dashboard/modals/project/DeleteProject.vue`
- `apps/dashboard-cza/src/components/dashboard/modals/user/CreateProject.vue`

Notes: Search currently filters only the loaded page, as its label states. The pilot is not yet browser-verified. Existing security/authentication and recommendation changes in the working tree predate this design work and are not completion evidence for this plan.

## Phase 2 — Reusable foundations

- [x] Define working typography, spacing, borders, control sizes, and color tokens from the pilot.
- [x] Implement the initial foundations locally in the dashboard as the first pilot.
- [x] Extract reusable foundations into `packages/ui` (`@cza/ui`) and migrate dashboard imports. Cross-app sharing is the default for reusable UI.
- [x] Separate app-specific behavior from shared presentation; the shared package has no dependencies on app stores, routers, APIs, or business types.
- [x] Expose opt-in styles/tokens. Neither excluded app imports the package or stylesheet; their source remains unchanged by extraction.
- [x] Establish primary, secondary, quiet, and destructive button patterns.
- [x] Establish labeled inputs, textareas, native selectors, help text, and validation messages.
- [x] Establish table, pagination, empty, loading, and error patterns.
- [x] Establish dialog structure, scrolling, focus management, and action placement.
- [x] Establish consistent notification styling and feedback placement.
- [x] Document component usage and the strategy that protects excluded editor screens.
- [x] Migrate the Projects pilot to the reusable foundations.
- [x] Add and pass seven focused component tests for interaction behavior.
- [ ] Confirm working token values through rendered visual review.
- [ ] Verify native dialog focus containment/background inertness, responsive layouts, and notification placement in a real browser.

Phase-two implementation:

- `packages/ui/src/styles.css`: shared opt-in styles and tokens, exported as `@cza/ui/styles.css`.
- `packages/ui/src/components/`: `UiButton`, `UiField`, `UiFeedback`, `UiPagination`, `UiDialog`, and `UiToast`, exported from `@cza/ui`.
- [Foundation usage guide](packages/ui/README.md): package consumption, APIs, examples, adoption, and exclusion strategy.
- Project create/edit/delete dialogs use native modal behavior, busy guards, and inline request errors. Editing clones member IDs so unsaved changes do not mutate the source project.
- Dashboard notifications use neutral feedback styling, keyboard/hover timer pausing, persistent-message support, and timer cleanup.
- `packages/ui/tests/foundations.spec.ts`: tests shared button activation, field associations, pagination, dialog lifecycle, and notification timing. `apps/dashboard-cza/tests/project-dialog.spec.ts` retains project-specific failed-save retry and draft-isolation coverage.
- Run `pnpm --filter @cza/ui test:unit`, `pnpm --filter @cza/ui build`, `pnpm --filter dashboard-cza test:unit`, and `pnpm --filter dashboard-cza build`. JSDOM tests mock the dialog top layer; they do not verify native browser focus containment or visual appearance.
- Test dependencies were added to the dashboard; existing workspace dependency resolutions were preserved. No source or styling changes were made to either excluded app in phase two.

Architecture update: shared-package extraction is implemented. Dashboard-local copies were removed, and consumers use the public package entry point. Project dialogs and toast queue/store management remain app-specific. Future eligible screens should consume the same package rather than copy its components. Styles are an explicit import, and Vue is a peer dependency.

## Phase 3 — Dashboard rollout

- [x] Finish shell consistency: navigation, sidebar, page headers, and responsive spacing.
- [x] `/dashboard/overview`: align metric cards, storage visualization, and status messages.
- [x] `/dashboard/users`: align Users, Invites, and Recovery Requests tabs and tables.
- [x] Align user creation/invitation, edit, and deletion dialogs.
- [x] `/dashboard/analytics`: align session selection, metrics, and selection details.
- [x] `/dashboard/arm`: align filters, itemsets, rule results, and explanatory sections.
- [x] `/login`, `/activate`, `/password`: align authentication forms and feedback.
- [x] `/`: align landing-page layout, typography, and calls to action.
- [x] `/about`: align its existing content; record that it is currently a placeholder without inventing product copy.
- [ ] Verify all dashboard routes and their responsive/interaction states.

Phase-three implementation notes:

- Dashboard pages consume `@cza/ui` controls, fields, feedback, dialogs, tables, and pagination. Reusable tabs and opt-in card, authentication, and navigation styles were added to the shared package.
- Removed the dashboard header's nonfunctional search fields. Page titles, sidebar labels, and primary actions use consistent presentation.
- User invitation/edit/delete dialogs share the native modal shell, busy-state guards, and inline failure feedback. Login supports form submission, associated labels, and inline credential errors. Registration keeps its fields available after a validation failure.
- Analytics session choices are native buttons, with retry feedback on loading failures. ARM retains its demo-data explanation and category behavior. The About page remains explicitly placeholder content.
- Shared styles use the CSS `components` layer so responsive utility classes can override base component layout.
- Seven shared UI tests and seven dashboard tests pass. Coverage includes tabs, busy/failed user workflows, login, registration mismatch, analytics retry, and ARM category selection.
- Browser-reviewed landing and login layouts at the available narrow viewport. Authenticated routes, valid activation/recovery links, desktop/tablet layouts, and remaining native-dialog interactions still need rendered verification; the final phase-three verification item remains open.
- Both excluded apps' 67 source-file hashes match the pre-phase-three baseline.

## Phase 4 — Configuration app, eligible screens only

- [x] `editor-cza /`: align landing-page styling.
- [x] `editor-cza /login`: align authentication form and feedback.
- [x] `editor-cza /about`: align existing placeholder content.
- [x] Apply navigation consistency only where it leaves `/editor` unchanged.
- [x] Verify route-specific preservation of the legacy editor navbar and ancestor layout in component tests and source checks.
- [x] Browser-review landing, login, and About at the available narrow viewport.
- [ ] Compare `/editor` before and after to verify no indirect visual changes.
- [ ] Review public pages at desktop and tablet sizes.

Phase-four implementation notes:

- Follow-up: the dashboard sidebar outer edge now uses shared `cza-sidebar` styling with the same 2px dark structural border as the header.

- User review: the older, thicker header and outlines provide better clarity than the thin gray treatment. Shared foundations now use a 2px dark structural border token while retaining current spacing. Dashboard headers consume the same shared header border. This is the design basis for subsequent phases.
- The configuration public header now includes the existing project selector and shared `UiAccountIdentity` avatar/name presentation when authenticated. The excluded editor retains its existing header unchanged. Login was visually reviewed at desktop width after this refinement; authenticated public-header review remains pending.

- Added `UiLanding`, `UiLoginForm`, `UiInfoPage`, and `UiPublicHeader` to `@cza/ui`. Dashboard and configuration public pages consume the same landing, login, and information components; authentication and routing remain app-owned.
- The configuration app uses a separate public navbar. On `/editor`, it retains the original navbar and exact ancestor layout classes. Shared CSS remains opt-in through namespaced selectors; existing app CSS and editor-specific components were not edited.
- Login retains safe internal redirects, guards duplicate submission, and supports inline failure/retry. About retains its existing placeholder copy.
- Eight shared UI tests, five configuration tests, and 82 dashboard tests passed, along with shared type-checking and both app production builds. Dashboard totals include concurrently added authentication tests. The configuration build retains its existing large IFC bundle warning.
- Browser review caught and fixed the public image URL after component extraction; the image now renders. Landing, login, and About were reviewed at the available narrow viewport. Authenticated editor comparison remains pending.
- Both excluded EditorView files, legacy navigation, editor components, and original CSS match the pre-phase-four source snapshot. Concurrent changes to both apps' authentication stores and Axios modules were preserved and are outside this design slice.
- Repository-wide whitespace checking reports an unrelated blank line at the end of `apps/dashboard-cza/src/types/types.ts`; that concurrent file was left untouched.

The customization workspace, its groups/combos/selections panels, IFC dialog, tag manager, and other dialogs used by the excluded `EditorView` are deferred.

## Phase 5 — Customer journey

- [x] `sistema-cza /`: refine landing-page typography, spacing, and calls to action.
- [x] `/about`: align explanatory content and section hierarchy.
- [x] `/login`: align authentication form and feedback.
- [x] `/preflight`: align project selection, description, and progression controls.
- [x] `/kbrs-filter`: align requirements form, results, and empty states.
- [x] `/options`: align option controls and preview states while preserving plan visibility and fullscreen behavior.
- [x] `/validation`: align financial summary, selected modules, and next/back actions.
- [x] Unify eligible navigation/project-selection surfaces without changing `/editor`.
- [x] Verify project selection and the Options → Validation → Editor and KBRS → Options handoffs in component tests.
- [ ] Verify these paths in an authenticated browser with representative project data.
- [ ] Compare `/editor` before and after to verify no indirect visual changes.

Phase-five implementation notes:

- `sistema-cza` now consumes `@cza/ui` for landing, About, login, public header/account identity, fields, buttons, feedback, cards, and choice/section styling. Reusable styling remains in the workspace package; project data, selection rules, costs, telemetry, and routing remain app-owned.
- Preflight reuses the header project dropdown with an enlarged project-name trigger, clear unavailable/empty feedback, and the existing customization guard. User feedback reversed the boxed native selector; project changes on Preflight are immediate, including its header dropdown. The reused selector defaults to confirmation elsewhere, preserving editor behavior. Options retain their plan canvas, rotation, fullscreen viewer, and floating preview access; controls now use neutral selection states and shared actions. Validation keeps cost/area calculations and editor handoff, with explicit image-failure feedback instead of endless loading. KBRS retains its demonstration behavior and profile handoff.
- Eligible pages use the shared header, including the existing project selector and account identity. The editor route retains its original navbar and exact ancestor layout classes. Neither EditorView, either legacy editor navbar, nor fullscreen viewer source was edited in this phase. A later Preflight refinement added an opt-out confirmation prop to the customer project selector; its default editor behavior is preserved.
- Removed full-screen-height nesting on Validation and replaced the Preflight layout so content fits below the header. Preserved explanatory About copy. Fixed the customer HTML entry from missing `main.js` to `main.ts`, and set the document language to Portuguese.
- Added Vue deduplication for shared-package consumption. The test harness uses the ESM test-utils entry to avoid two Vue runtimes. Replaced the obsolete starter smoke test with public-page/editor-isolation coverage, and added journey handoff and failure-state tests.
- Customer production build/type-check passed; 18 customer tests and eight shared UI tests passed. The existing large IFC bundle warning remains. Tests mock data and do not establish authenticated end-to-end behavior.
- Browser-reviewed landing and login at desktop and 390px width, and About at 390px. Authenticated journey screens, tablet layout, fullscreen interactions, and editor before/after visual comparison remain pending.

## Phase 6 — Completion review

- [ ] Review eligible pages side by side for consistent typography, spacing, colors, borders, and controls.
- [ ] Verify desktop, tablet, and mobile layouts, long content, and horizontal overflow.
- [ ] Verify keyboard operation, visible focus, accessible labels, contrast, and dialog focus restoration.
- [ ] Verify loading, empty, error, success, and disabled states where applicable.
- [x] Run relevant type-checks and production builds for every changed app.
- [x] Run relevant existing tests for changed behavior; add focused tests only where they provide meaningful regression coverage.
- [ ] Confirm both excluded editor screens and their shared dependencies retain their appearance and behavior.
- [x] Review diffs for unrelated changes and document any remaining limitations.
- [ ] Obtain user review of the completed design rollout.
- [ ] Record final delivery status here. Push only if separately authorized.

### Phase-six review — 2026-11-18

- Fixed the dashboard mobile sidebar: closed mobile navigation is now unmounted instead of translated off-screen where it could still receive keyboard focus. The shared `UiNavigationDrawer` uses the native `UiDialog` shell for Escape, modal behavior, and focus restoration; it closes when the viewport crosses the desktop breakpoint and removes its resize listener. Desktop navigation remains separate and CSS-hidden on mobile.
- Added explicit dialog attribute forwarding for the drawer variant. The dashboard menu trigger exposes its expanded state and dialog popup type. Its content column can shrink within the flex layout to reduce overflow.
- Labeled the dashboard confirmation-token input and reveal button, exposed toggle state, and restored shared visible keyboard focus and control sizing.
- Verification: shared UI type-check and 10 tests; dashboard build/type-check and 86 tests; configuration build/type-check and five tests; customer build/type-check and 19 tests. Total: 120 passing tests. The two new shared tests cover drawer dismissal/focus restoration and breakpoint cleanup. Native browser top-layer behavior remains mocked in JSDOM.
- Both excluded EditorViews, both legacy editor navbar files, and the customer fullscreen viewer match the saved phase-five baseline. Customer project selector confirmation is intentionally opt-out on Preflight only; default editor behavior remains covered by tests. This is source/component evidence, not a rendered before/after comparison.
- Scoped whitespace checks passed. Existing authentication/security/API changes and other unrelated work remain in place; no commits or pushes were made. Configuration/customer builds retain their existing large IFC bundle warnings.

Remaining acceptance work:

- Browser control could not start on this review attempt: the local process security environment failed (`CreateProcessSecurityEnvironment`, `0x8007000F`). Local preview servers were listening on 5173/5174/5175, but no fresh browser observations were possible. Previous phase-five public-page screenshots are not evidence for the new drawer.
- Review the dashboard drawer, dialogs, focus containment/restoration, desktop/tablet/mobile layouts, long content, and horizontal overflow in a working browser.
- Review authenticated dashboard data states and customer Preflight → Options → Validation → Editor / KBRS → Options flows, including plan fullscreen behavior, using representative project data.
- Legacy project dropdown options still use click-only list items. Their keyboard migration needs an opt-in shared implementation for eligible screens while preserving the excluded editors; do not mark keyboard acceptance complete.
- Complete excluded-editor visual comparisons and obtain user review. Phase 6 remains open until these acceptance items are resolved.

## Progress log

| Date | Slice | Outcome | Remaining verification |
| --- | --- | --- | --- |
| 2026-11-09 | Inventory and direction | Mapped three apps and selected the customer app as the visual basis. Created working branch. | Rendered baseline comparison. |
| 2026-11-09 | Projects pilot | Updated seven dashboard files; table, search, pagination, dialogs, and shell styling. Dashboard build/type-check and diff whitespace check passed. | Browser review, responsive/accessibility checks, and interaction verification. |
| 2026-11-09 | Reusable foundations | Added dashboard-local tokens and five UI primitives, migrated Projects and notifications, and documented usage. Seven component tests passed. | Rendered token review and real-browser verification of native dialog behavior and responsive layouts. |

| 2026-11-09 | Shared workspace extraction | Moved six reusable components and styles to `@cza/ui`, migrated dashboard imports, and split shared/component integration tests. Six shared tests, one dashboard integration test, shared type-check, and dashboard production build passed. All protected app source hashes unchanged. | Rendered visual and native-browser verification; adoption by eligible screens in later phases. |

| 2026-11-09 | Dashboard rollout | Applied shared patterns across shell, overview, users, analytics, ARM, authentication, landing, and placeholder About. Added seven regression tests (14 total passing). Shared/dashboard checks passed; landing and login reviewed at narrow viewport. | Authenticated routes, valid account links, desktop/tablet and native-dialog browser review. |

| 2026-11-18 | Completion review | All frontend builds/type-checks and 120 tests passed; fixed dashboard drawer focus behavior and account-control labels. Protected editor source checks passed. | Browser tooling unavailable; authenticated, responsive, legacy-selector keyboard, and user acceptance remain open. |

## Definition of done

All in-scope routes use the agreed visual patterns, reusable foundations live in shared workspace packages rather than duplicated app-local implementations, their important states and interactions have been reviewed, affected apps pass the relevant checks, and remaining limitations are explicitly recorded. Both excluded editor screens remain unchanged. A successful build alone does not complete visual verification.
