# @cza/ifc

Shared IFC runtime for both CZA frontends. The configuration IFC dialog and customer viewer consume the same package through app-owned workflow adapters. See [the migration plan](../../EDITOR_UNIFICATION_PLAN.md).

## Imports and ownership

| Export                | Responsibility                                                         |
| --------------------- | ---------------------------------------------------------------------- |
| `@cza/ifc/core`       | Viewer instance, byte loading, lifecycle/state and category exclusions |
| `@cza/ifc/camera`     | Gizmo, projection, fitting and reset                                   |
| `@cza/ifc/plans`      | Level discovery, plan styling and navigation                           |
| `@cza/ifc/visibility` | Roof/slab inventory and visibility                                     |
| `@cza/ifc/capture`    | Transparent PNG capture with state restoration                         |
| `@cza/ifc/area`       | Slab-surface calculation with bounding-box fallback metadata           |
| `@cza/ifc/fragments`  | Fragment bytes and properties, without downloads                       |
| `@cza/ifc/vue`        | Mount/unmount ownership and reactive subscriptions                     |

Create one viewer and attach each required feature once, before initialization. Feature factories share that instance. No module creates a scene at import time. Keep project/store/authentication access, file pickers, uploads, downloads, naming policy and notifications in app adapters.

```ts
import { createIfcViewer, architecturalEntityExclusions } from '@cza/ifc/core'
import { createPlanControls } from '@cza/ifc/plans'
import { createCapture } from '@cza/ifc/capture'

const viewer = createIfcViewer({
  excludedCategories: architecturalEntityExclusions,
})
const plans = createPlanControls(viewer)
const images = createCapture(viewer)
await viewer.initialize(container)
await viewer.load(bytes, 'base.ifc')
if (plans.plans.value.length) {
  await plans.selectPlan(plans.plans.value[0].id)
  const png = await images.capture('base.ifc')
  // App decides whether to display, download or upload png.
}
await viewer.dispose()
```

`load` accepts an ArrayBuffer and logical filename, returning `true` if published or `false` if superseded. It does not fetch URLs. State distinguishes initializing, empty, loading, ready, error and disposed; error state includes operation/cause. Resolve protected URLs and cancel network requests in the app adapter.

Non-cancellable engine operations are serialized. A newer load invalidates an older result. Disposal marks the instance disposed immediately, rejects queued/new operations, waits for active engine work and then frees resources. It is idempotent. Do not reuse a disposed instance; create another when reopening a dialog. The Vue adapter registers disposal on unmount; app-owned requests/URLs still need app cleanup.

For Vue, call `useIfcViewer(container, options)` during component setup, attach features to its `viewer`, and subscribe using `useIfcState(feature.plans)` or `useIfcState(feature.elements)`. The adapter initializes on mount. Calling `viewer.initialize` again from an app mount handler awaits the same initialization promise.

## Preserved configuration behavior

- Architectural category exclusions, architectural bounding-box fitting, plan styles, gizmo and camera defaults come from the configuration baseline.
- Capture retains structural recoloring, tight orthographic framing, transparency and a 4000px longest dimension. It returns a PNG File with `image/png` MIME. The configuration adapter downloads and uploads it; the runtime performs neither action.
- Camera, renderer, materials, hidden elements and grid state are restored after capture, including failure. Previously hidden items remain hidden.
- Area returns `{ value, method, visibleOnly }`. The existing slab algorithm considers upward faces near the ground and falls back to whole-model X/Z bounds. That fallback is not a visible-only or multi-storey area guarantee. This extraction does not redefine the business meaning of area.
- Visibility is a rendering setting, not a modification to source IFC bytes.
- The original app-specific `menuLateral` DOM lookup was removed from camera fitting. Fit uses model bounds and the viewer camera.

## Customer composition

`apps/sistema-cza/src/composables/useCustomerIfc.ts` imports core, camera, plans, capture and the Vue adapter. It imports neither area nor visibility. The app retains its floating-menu UI, original-server-IFC download after a local import, and PNG download without upload. Protected URLs and file pickers remain app-owned.

Named shared options preserve rendering differences without separate engines:

- Core `bounds: 'all'` includes the whole imported model; configuration defaults to architectural elements. Customer category exclusions remain limited to reinforcing/tendon entities.
- Plan views do not render the former red bounding-box debug outline in either app.
- Capture `colors: 'model'` retains model colors; default `structural` recolors architectural elements.
- Capture `framing: 'origin-scaled'` preserves the customer origin-centered sphere fit; default `tight-bounds` fits model bounds and tightens orthographic framing.
- Capture `resolution: { mode: 'viewport', scale }` uses scaled viewport dimensions; default `{ mode: 'longest-edge', pixels: 4000 }` retains configuration output sizing. Customer passes four times device pixel ratio, matching its old two-times size/two-times pixel-ratio behavior.

Capture restoration and PNG MIME/naming are shared across both policies. Real-browser visual parity remains a separate acceptance check.

The Vue adapter accepts a structural container reference so supported Vue patch versions can consume it. Customer wraps shared plan state in its own `computed` reference for template type compatibility. Both apps deduplicate Vue at build time; the runtime dependencies themselves are owned only by this package.

## Verification

Run `pnpm --filter @cza/ifc check-types` and `pnpm --filter @cza/ifc test:unit`. Configuration integration checks live in `apps/editor-cza/tests/ifc-dialog.spec.ts`.

Customer workflow tests live in `apps/sistema-cza/src/__tests__/customer-ifc.spec.ts`. Run `pnpm --filter @cza/ifc verify-consumers` to build both production apps and assert their actual rendered module graphs: customer excludes area/visibility, configuration includes them, neither bundles an app-local engine, and each contains one Three runtime. This writes normal app build outputs, not a deployment.

Tests cover instance ownership, stale loads, disposal during parsing, failure/retry, capture policies/restoration and app file workflows with mocked SDK/WebGL boundaries. They do not establish visual parity or actual GPU resource release. Browser review with a representative IFC remains required. Production graph checks verify module inclusion boundaries; they do not claim a particular byte-size reduction.
