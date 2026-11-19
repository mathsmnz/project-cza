# Shared IFC codebase — staged implementation plan

Started: 2026-11-18. Updated: 2026-11-19. Status: Steps 1 and 2 code migration implemented; both apps use one shared IFC implementation. Automated checks and production module-boundary verification pass. Real-browser parity acceptance remains open; Step 3 UI unification has not started.

User clarification — 2026-11-19: the red bounding-box outline was a debugging aid, not a UI requirement. Its rendering and `showBounds` option have been removed from the shared plan controls, so neither viewer displays it. Earlier implementation notes mentioning preservation of that outline are historical.

Source inventory: [EDITOR_UNIFICATION_MAP.md](EDITOR_UNIFICATION_MAP.md).

## Objective and scope

Maintain one IFC implementation in the monorepo. Both applications consume it through explicit imports; each keeps its own UI composition and application workflows. Shared behavior must not be copied into app-local models or controllers.

This work brings the previously excluded editors into scope. The first implementation step is shared-code extraction, not a visual redesign. Existing authoring workflows, authentication, API contracts and unrelated working-tree changes must be preserved. No Git push without authorization.

## Ownership

| Layer | Owns | Must not own |
| --- | --- | --- |
| `packages/ifc` (`@cza/ifc`) | Scene/model lifecycle, IFC parsing, plans, camera, gizmo, visibility, image capture, optional area and fragment export | App stores, router, project IDs, authentication, backend uploads, toast text, file pickers, automatic downloads |
| `@cza/ifc/vue` | Thin Vue lifecycle/state adapter over the shared runtime | A second runtime implementation or business controller |
| `packages/ui` (`@cza/ui`) | Reusable presentation primitives; later, reusable viewer controls where justified | Three/ThatOpen engine ownership or authoring business rules |
| Customer app | Customer viewer layout, selection/project resolution, original-asset download, capture download and user feedback | IFC algorithms or a copied editor model |
| Configuration app | Authoring workspace/dialog layout, file upload, capture upload/download, area-to-selection mapping, publishing | IFC algorithms or a copied editor model |

Different app adapters are expected: they implement different workflows. Identical orchestration that later appears in both adapters should be extracted once, rather than maintained twice.

## Package shape

```text
packages/ifc/
  package.json
  tsconfig.json
  src/
    core/                 # instance creation, loading, state, disposal
    camera/               # camera operations and gizmo
    plans/                # level discovery, activation, exit
    visibility/           # entity inventory and hide/show
    capture/              # PNG rendering and restoration
    area/                 # optional measurement algorithm and result metadata
    fragments/            # optional fragment export
    vue/                  # useIfcViewer and readonly reactive state
    internal/             # shared engine adapters; not public exports
  tests/
```

Explicit package subpath exports: `@cza/ifc/core`, `/camera`, `/plans`, `/visibility`, `/capture`, `/area`, `/fragments`, `/vue`. Follow existing workspace source-export conventions. Keep Vue a peer of the Vue adapter; pin compatible IFC runtime versions consistently with the consuming apps and verify resolution in the lockfile.

No import-time scene creation, event listeners or rendering loops. Do not export every capability through a root barrel that eagerly wires them together. Optional modules receive the same viewer instance; they never create independent worlds behind its back. Public types should use package-owned DTOs where practical, with ThatOpen internals kept private.

## Composition contract

The following names are proposed API shapes, not existing exports:

```ts
// Both apps
import { createIfcViewer } from '@cza/ifc/core'
import { createCameraControls } from '@cza/ifc/camera'
import { createPlanControls } from '@cza/ifc/plans'
import { createCapture } from '@cza/ifc/capture'

// Configuration app additionally
import { createVisibilityControls } from '@cza/ifc/visibility'
import { createAreaCalculator } from '@cza/ifc/area'
```

The Vue adapter creates/owns one viewer on mount, exposes state and disposes it on unmount. Feature factories attach to that instance and register cleanup with it. Components use the adapter rather than creating a second instance themselves. Configuration can instantiate its viewer only when the dialog opens; expensive optional features can use dynamic imports when justified.

Explicit imports establish dependency boundaries; they are not a guarantee that all transitive vendor code disappears from the bundle. Check the production module graph before claiming a payload reduction. Capability availability controls UI composition; backend authorization remains independent.

### Core contracts to implement first

- One viewer per mounted container, with deterministic ownership of world, renderer, managers, model, listeners, animation work and observers. No shared mutable module-level scene.
- Separate initialization from model loading. Core loading accepts bytes with a logical name. App adapters resolve protected URLs or browser Files to bytes; there is no advertised-but-unimplemented Blob path.
- Explicit states: initializing, empty, loading, ready, error and disposed; operation-specific busy/error state where needed. Expose structured errors for app-local messages.
- Latest load wins. Cancel fetches in app adapters and ignore/dispose stale parsing results in the runtime when parser cancellation is unavailable. Disposed instances cannot publish late state updates.
- `dispose()` is idempotent and cleans feature resources as well as core resources. Reopening a dialog creates a fresh owned instance, rather than retaining an implicit global world.
- Capture returns PNG data and metadata without downloading/uploading. Restore camera, renderer, materials, visibility and grid state on both success and failure.
- IFC download/upload uses explicitly selected source bytes; fragment export is a separate operation. Visibility changes do not silently rewrite IFC bytes.
- Area returns value plus method/fallback metadata. Preserve the current algorithm initially; avoid silently redefining business area during extraction.

## Migration sequence

### Step 1 — shared runtime and first consumer

1. Record a small behavior baseline from the current code and representative IFC fixtures: loading, levels, camera, visibility, capture output and area. Use the same model for both viewers.
2. Create `packages/ifc` with exports, type-checking and focused test setup. Establish instance ownership and the load/state/disposal contract first.
3. Reconcile the two models into shared feature modules. Use configuration-only capabilities as optional modules; preserve required differences through named options, never app-name branches or duplicate engines.
4. Move gizmo/camera and controller behavior into the package. Keep file picking, protected fetch, upload/download and toast handling in the apps.
5. Migrate configuration IfcEditor first because it exercises the largest capability set. Keep its current UI and workspace events. Remove its old model/controller/gizmo once there are no remaining imports.

Acceptance: configuration viewer uses only shared IFC implementation; import, level selection, visibility, area event, save and capture flows work; open/close and route-unmount cleanup pass. Customer remains functional on its existing implementation during this temporary migration stage. Step 1 alone does not complete the single-codebase objective.

### Step 2 — second consumer and removal of duplication

1. Migrate customer EditorView using core, camera, plans and capture only.
2. Keep selection/project fetch and file action semantics in its app adapter. Preserve original-server-IFC download initially and make this behavior explicit in tests; changing its meaning is a separate UX decision.
3. Remove remaining app-local IFC model/controller/gizmo files. Temporary compatibility wrappers, if used, must be thin re-exports and removed by the end of this step.
4. Search the monorepo for other engine imports and consumers before removing app dependencies. Keep direct dependencies where other code still uses them.

Acceptance: both viewers run against the same package; no duplicated IFC engines/controllers/gizmos remain in the apps; customer imports no authoring area/visibility module; both app production builds/type-checks pass.

### Step 3 — unify presentation

1. Reuse `@cza/ui` buttons, fields, feedback, dialogs and focus patterns.
2. Extract common viewer controls only where presentation and interactions genuinely match; retain separate page/dialog composition and configuration workspace.
3. Address responsive sizes, toolbar overflow, keyboard operation and focus restoration.

Acceptance: consistent design language with task-appropriate UI; no customer exposure of authoring actions; desktop/tablet/mobile and authenticated workflows reviewed.

Implementation status (2026-11-19): shared presentation and app migrations implemented. Automated verification is recorded below. Real-browser responsive, focus and authenticated acceptance remains open.

## Behavior reconciliation defaults

| Difference | Initial approach |
| --- | --- |
| Capture destination | Shared capture produces data; customer downloads; configuration downloads and uploads |
| Capture framing/colors/resolution | One renderer with explicit capture options/presets preserving current use cases; choose a common visual default after side-by-side review |
| IFC category filters | Explicit loading options preserving existing exclusions initially; centralize presets in shared code |
| Level/camera controls | Shared operations; UI decides which buttons/selectors invoke them |
| Area and visibility | Optional capabilities imported by configuration only |
| Project and selection IDs | App-owned; runtime receives logical file names/bytes, not project stores |
| Publish/save timing | Preserve existing configuration workflows; not part of engine extraction |

Any compatibility option must represent a named behavior, not a permanent `customer`/`configuration` fork. Defaults and deviations should be documented at their call sites.

## Verification and completion

Meaningful automated coverage: concurrent instances do not share state; repeated mount/dispose and double-dispose are safe; stale load completion cannot replace a newer model; capture restores changed state after an injected failure; app adapters preserve file names/destinations and area events. Use real browser/WebGL verification for rendering, camera, capture and resource lifecycle rather than claiming mocked DOM tests establish these.

- [x] Shared package contracts and ownership established.
- [x] Configuration migrated and its duplicate engine removed.
- [x] Customer migrated and remaining duplicate engine removed.
- [x] Optional feature imports and production dependency graph inspected.
- [x] Relevant package tests and both app builds/type-checks pass.
- [ ] Same-model browser parity, failure paths and repeated lifecycle verified.
- [x] Mapping/tracker updated with actual results and remaining limitations.

### Step 1 implementation record — 2026-11-18

- Added `packages/ifc` with explicit core, camera, plans, visibility, capture, area, fragments and Vue exports. Each viewer owns its component managers, scene and cleanup; optional modules register against that instance.
- Migrated configuration IfcEditor through `useConfigurationIfc`. The app owns file picking, protected-file fetch, filename policy, uploads, downloads, toast presentation and area events. Its workspace and dialog visual design are retained; file buttons now guard repeated operations.
- Removed configuration's old `src/editor/editorModel.ts`, `editorController.ts` and `gizmo/gizmo.ts`. The customer engine remains unchanged for Step 2. Existing unrelated work was preserved; no commits or pushes.
- Added serialized engine work, latest-load result invalidation, idempotent deferred disposal, unmount cleanup, observer/gizmo listener cleanup and capture-state restoration. Capture returns a PNG File rather than triggering downloads inside the model. Removed the app-specific sidebar DOM lookup from camera fitting.
- Verification: shared type-check and five runtime/capture tests; configuration type-check/build and nine tests (four new workflow tests); customer type-check/build. Both app builds retain large IFC-bundle warnings. Tests mock SDK/WebGL boundaries and do not establish GPU/rendering parity.
- Local IFC fixtures were found under the sibling `cza_terminal/upload-dir`. A temporary same-model comparison harness was prepared, but browser control failed to initialize twice. Isolated Chrome/Edge headless launches produced no DOM report or usable rendering evidence. Temporary harness/baseline/fixture copies were removed. Authenticated upload/download, actual rendering, and repeated real-WebGL lifecycle review remain open.
- Source subpaths are separate and optional factories are composed explicitly; production bundle-size reduction has not been demonstrated. Keep the dependency-graph acceptance item open until the second consumer is migrated and the production graphs can be compared.

The codebase unification is complete after Step 2 acceptance, not merely after moving two implementations into one folder. Step 3 is the subsequent UI work.

### Step 2 implementation record — 2026-11-19

- Customer EditorView now consumes `@cza/ifc` through `useCustomerIfc`, importing core, camera, plans, capture and the Vue adapter. Its floating-menu layout is retained; failure/retry feedback and busy guards were added for file operations.
- Removed the customer `src/editor/editorModel.ts`, `editorController.ts` and `gizmo/gizmo.ts`. Neither app retains an IFC engine or compatibility re-export. Both apps now depend on `@cza/ifc`; direct Three/ThatOpen/web-ifc dependencies and Three type dependencies were removed from the app manifests. Runtime versions remain owned by the shared package.
- Added named shared policies for whole-model versus architectural bounds, plan bounds outline, capture colors, framing and resolution. Customer uses whole-model bounds, its original reinforcing-entity exclusions, no red outline, model-colored capture, origin-scaled framing and viewport-scaled resolution. Configuration defaults remain unchanged. These are options in one implementation, not app-name branches or duplicate engines.
- Customer export still downloads the original protected server IFC after local import. Customer capture only downloads a PNG; configuration still downloads/uploads its PNG. Import cancellation is a no-op; pending fetches are aborted and late object URLs are revoked on unmount.
- The apps use different compatible Vue patch versions. The shared Vue adapter now accepts a structural container reference, and customer plan state is exposed through an app-owned computed ref. Both apps retain Vue deduplication without a Vue version upgrade.
- Verification: six shared-runtime tests, nine configuration tests, 25 customer tests (40 total); shared and both app type-checks; both production builds. Scoped whitespace checks passed. Existing large IFC-bundle warnings remain.
- `pnpm --filter @cza/ifc verify-consumers` builds both apps and asserts their rendered module graphs. Customer contains camera/capture/core/plans/Vue, with no area or visibility modules; configuration includes area and visibility. Each contains exactly one Three runtime and zero app-local engine modules. This verifies boundaries, not a claimed byte-size reduction.
- Real-browser rendering/capture/lifecycle parity remains unverified following the tooling failures recorded in Step 1. Builds and mocked tests are not substitutes for those observations. No commits or pushes were made.

### Step 3 implementation record — 2026-11-19

- Added `UiViewerLayout`, `UiViewerControls` and `UiPanel` to `@cza/ui`. Both viewers share canvas/sidebar composition, labeled native level selection, shared buttons and loading/empty feedback. Components receive data and emit events; they import no IFC engine, app store or API.
- Customer remains a page with import, original-server-IFC export, capture, level selection and reset. Configuration remains a dialog with its file destinations, visibility, area and camera controls. No authoring capabilities were added to the customer graph.
- Replaced configuration's fixed 900×600 viewer with a viewport-sized `UiDialog` variant. Desktop uses separate controls and canvas columns; narrow screens place the canvas above scrollable controls. App ancestors use dynamic viewport height and allow the viewer region to shrink below navigation.
- Migrated group, combo, selection, base-model and tag dialogs to the native shared dialog shell. They inherit Escape dismissal and opener focus restoration. Shared fields/buttons preserve app-owned form payloads. Base-model save errors remain inside the dialog and repeated saves are guarded; IFC notifications use `UiToast inline` so they remain in the modal top layer. Tag feedback is also inside its dialog.
- Configuration's toolbar wraps, card actions are always visible, group selection uses native buttons, IFC association is natively disabled without a base file, and plant file statuses have text labels. Neutral shared surfaces retain structural outlines; the red debug model outline remains removed.
- Both editor routes now use their existing shared-design headers. Project selectors use labeled native selects and the shared confirmation shell. Customer Preflight retains immediate project switching; other routes retain confirmation before changes are applied.
- Verification: 13 shared UI tests, 13 configuration tests and 26 customer tests pass (52 total). Coverage includes level events/empty states, inline modal errors, card action routing, disabled IFC association, form payloads and existing file/capture workflows. Both production builds pass; module-graph verification still reports one Three runtime per app, no app-local engines, and no customer area/visibility modules. Existing large-bundle warnings remain.
- Browser control was retried and failed to initialize with `CreateProcessSecurityEnvironment` (`0x8007000F`). Desktop/tablet/mobile rendering, native focus containment, long-content overflow and authenticated IFC workflows remain unverified. Automated checks do not complete this acceptance. No commits or pushes were made.
- Final shared UI and all three app type-checks pass, including the dashboard as another consumer of the shared field/dialog primitives. Scoped whitespace checks pass. A concurrent demo API addition briefly blocked app checks; its route guards were corrected in the shared workspace without changes from this task.

Remaining Step 3 acceptance:

- [x] Shared presentation consumed by both viewers and the configuration workspace.
- [x] App-specific authoring/viewing workflows and optional engine boundaries retained.
- [x] Component tests and both production builds pass.
- [ ] Review both viewers at desktop/tablet/mobile sizes with the same IFC fixture.
- [ ] Review native modal focus, keyboard-only operation and focus restoration in a browser.
- [ ] Review authenticated import/export/save/capture, project switching and form error/retry flows.

### Header presentation correction — 2026-11-19

- User clarification: retain the legacy header and project-dropdown presentation while preserving the added functionality. Reference: configuration's legacy `NavBar.vue` and customer header/selector/Preflight at Git revision `2070874`.
- Both app headers use the shared header's `legacy` presentation variant. The compact project-name/chevron dropdown is restored; Preflight uses the original large title-style trigger with a full-width, left-aligned menu.
- One `UiProjectDropdown` implements both presentations. Native option buttons add keyboard navigation, Escape/outside dismissal and trigger focus restoration. App wrappers retain shared confirmation dialogs/toasts and project-store behavior, including immediate switching on Preflight and confirmation elsewhere. New navigation links, feedback and demo banners remain intact.
- This supersedes the Step 3 native-select presentation choice above. Browser-rendered comparison remains pending because browser control is unavailable.

### Capture/gizmo correction — 2026-11-19

- User reported that generating an image leaves the orientation gizmo filling the viewer. Two shared-runtime defects were identified: capture disabled `Components.enabled`, which terminates the SDK's animation-frame chain, and gizmo mouse handlers rendered the overlay directly with the main canvas viewport.
- Capture now pauses `world.enabled` and restores it in `finally`, leaving the global scheduler alive. Gizmo pointer handlers only update highlight state; its existing viewport-controlled overlay pass owns all rendering.
- Eleven shared-runtime tests pass, including successful capture, render/encoding failures, world/scheduler restoration, and pointer interaction during capture without drawing an oversized gizmo. These are runtime-boundary tests; real WebGL/browser verification remains pending.
