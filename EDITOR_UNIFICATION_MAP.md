# Editor unification: current-state map

Date: 2026-11-18. Status: source analysis complete; rendered UI and runtime comparisons pending.

Implementation follow-up: [Steps 1–3 plan and results](EDITOR_UNIFICATION_PLAN.md). Both apps use `packages/ifc`, through configuration's `useConfigurationIfc.ts` and customer's `useCustomerIfc.ts`. Both original model/controller/gizmo sets were removed. Step 3 adds shared viewer layout/level controls in `@cza/ui`, migrates configuration dialogs/cards and adopts shared-design headers. The inventory below preserves the pre-extraction baseline, so references to the old files and layouts are historical. Rendered comparison remains pending.

The user has brought both editor screens into scope for mapping their divergences, MVC responsibilities, and UI before implementation. This document does not implement a redesign or declare the earlier design tracker's editor-preservation checks complete. Findings describe the current working tree, which contains other uncommitted work.

## 1. What is being unified?

There are three relevant surfaces, not two equivalent editor pages:

| Surface | Purpose | Entry point |
| --- | --- | --- |
| Customer editor | View the selected house IFC after the customer journey; import locally, download IFC, generate an image, inspect levels | [Customer EditorView](apps/sistema-cza/src/views/EditorView.vue) |
| Configuration workspace | Author groups, combos, selections, base-house metadata and tags; manage files and publish customization data | [Configuration EditorView](apps/editor-cza/src/views/EditorView.vue) |
| Configuration IFC editor | Load/save base or selection IFC, manipulate its view, calculate area, generate/upload plan images | [IfcEditor dialog](apps/editor-cza/src/components/editor/modals/IfcEditor.vue) |

The closest functional pair is the customer EditorView and configuration IfcEditor. The configuration workspace surrounds that viewer with additional authoring workflows. Shared appearance does not imply exposing publishing or project-editing actions to customers.

## 2. MVC map

MVC is a useful responsibility map here, but neither app has a strict MVC boundary. Vue templates are views; their scripts also orchestrate business actions. The files called editorModel contain rendering, interaction, and browser-download behavior as well as state.

| Responsibility | Customer app | Configuration app |
| --- | --- | --- |
| Domain model | `stores/data.ts`: current selection and selection ID; `stores/projects.ts`: project/customization context | `stores/projects.ts`: project/customization context; EditorView refs hold groups, selections, selected group, edit drafts, base area and file flags |
| Shared data contracts | App types re-export contracts from `@cza/api/types` | Same shared contracts: Group, Combo, Selection, CustomizationSchema, ProjectResponse and tags |
| IFC model/runtime | [editorModel.ts](apps/sistema-cza/src/editor/editorModel.ts): ThatOpen components, fragments, IFC loader, Three scene, camera, plans, styling, readiness, capture | [editorModel.ts](apps/editor-cza/src/editor/editorModel.ts): same foundation plus element visibility, area calculation, camera helpers and richer capture |
| IFC controller | [editorController.ts](apps/sistema-cza/src/editor/editorController.ts): container validation, setup, import, fragment export, plan entry/exit, capture, disposal | [editorController.ts](apps/editor-cza/src/editor/editorController.ts): same adapter plus visibility, projection, fitting, reset and area APIs |
| View | EditorView template: canvas, loading overlay, collapsible floating menu, level buttons | EditorView template: authoring toolbar and three cards; IfcEditor template: canvas dialog, camera tools, visibility list, level selector and file actions |
| Application orchestration currently inside views | Reads project/selection, fetches protected IFC URL on mount, downloads original file and revokes URL on unmount | EditorView owns CRUD, JSON import/export, publishing, image upload and base metadata update. IfcEditor owns protected file loading, upload, capture/upload, area events and explicit close cleanup |
| Additional controllers inside child components | Project selector/navigation interactions | Group/selection dialogs fetch tags; TagsManager performs tag CRUD; other dialogs emit edited payloads |

### Data flow

```mermaid
flowchart TD
  CJ[Customer journey] --> DS[Selection and project stores]
  DS --> CV[Customer EditorView]
  CV --> CA[Protected IFC URL API]
  CV --> CC[Customer IFC controller]
  CC --> CM[Customer IFC model and gizmo]
  PS[Configuration project store] --> WV[Configuration EditorView]
  WV --> ED[Group / Combo / Selection / Base / Tag dialogs]
  WV --> API[Customization and project APIs]
  WV --> IV[IfcEditor dialog]
  IV --> IC[Configuration IFC controller]
  IC --> IM[Configuration IFC model and gizmo]
  IV --> FA[File download / upload APIs]
  IV -->|area-calculated / close| WV
```

### Current coupling to account for

- Both IFC models create ThatOpen component managers at module scope. Configuration also keeps world, grid and highlighter setup state at module scope; customer world/grid are inside the composable. A shared package must define instance ownership rather than accidentally sharing one scene across viewers.
- Both models open browser file pickers and trigger image downloads. Capture is therefore not a pure rendering operation.
- Configuration workspace assigns store customization arrays directly to local refs. These are not isolated draft copies; publication is a separate API action, but local mutations can already affect store objects.
- Both routes select legacy navigation/layout through `App.vue`. A viewer-only refactor will not unify the surrounding header, project selector or viewport sizing.

## 3. IFC functionality divergences

| Capability | Customer viewer | Configuration IFC dialog |
| --- | --- | --- |
| Initial file | Current selection ID + `.ifc` from current project; fetched on mount | Base or selection filename passed as props; auto-load when `hasFile`, filename and project are available; otherwise empty scene |
| Local IFC import | Loads into renderer | Loads into renderer, retains ArrayBuffer, calculates area and emits it to workspace |
| IFC action | “Exportar Modelo” downloads `projectFileUrl`, the original server file | “Salvar IFC” uploads the retained loaded bytes under the supplied base/selection filename |
| Fragment export | Controller API exists but view does not call it | Controller API exists but dialog does not expose it |
| Levels | Collapsible list of buttons; explicit reset view button | Native select; level changes apply while orthographic UI state is active; capture explicitly selects the chosen level |
| Camera UI | Gizmo and level/reset controls | Gizmo plus home, fit and top/3D toggle; UI toggle calls plan/reset functions, not the exported `toggleProjection` helper |
| Visibility | No roof/slab controls exposed | Lists IFCROOF/IFCSLAB items; individual hidden IDs and master toggle |
| Area | No area API | Slab top-surface calculation, bounding-box footprint fallback; emits base/selection area; visible-only recalculation action |
| Capture output | PNG download; returned File has `.jpg` name despite PNG content; return value ignored by view | PNG download plus returned `.png` File uploaded by dialog |
| Capture rendering | Resizes live renderer at 2x dimensions/pixel ratio; fits plan | Offscreen render target up to 4000px longest dimension, structural recoloring and tighter orthographic framing |
| Capture state | Renderer restoration on normal path, without encompassing `finally` | Material/background/renderer restoration in `finally`; other state still needs failure-path review |
| Import filtering | Excludes tendon anchors and reinforcing entities | Also excludes IFCSPACE, IFCSITE, IFCGRID and IFCANNOTATION |
| Lifecycle | View revokes protected URL; does not call controller disposal. Model disposal only disposes camera | Explicit dialog close revokes URL and calls disposal; model cleans model/plans/fragments and removes canvas, retaining world for reuse |
| Feedback | Loading overlay; no explicit load-error/retry UI in route | Loading overlay and local toast for load/save/capture upload; empty-scene fallback on initial load failure |

Both package manifests declare the same core runtime versions: ThatOpen components/front 2.4.4, fragments 2.4.0, Three 0.160.1 and web-ifc 0.0.66. The divergence is implementation rather than a declared runtime-version split. Direct directory comparison shows changes in all three corresponding files: controller, model and gizmo (656 insertions / 116 deletions in the configuration copy relative to customer at this snapshot).

## 4. UI inventory and divergences

These observations come from templates/CSS, not fresh screenshots or a browser run.

| UI dimension | Customer | Configuration |
| --- | --- | --- |
| Main layout | Fixed full-size viewer; floating menu at `top-20 left-4`, expanded width 18rem | Scrollable workspace with `max-w-7xl`; one column expanding to three at `lg`; IFC inside a 900x600 dialog |
| Header | Legacy customer navbar/project selector | Separate legacy configuration navbar/project selector; workspace title and seven toolbar actions |
| Viewer controls | Left vertical menu, inline SVGs, text actions and expandable levels | Bottom action bar, native level select, right circular icon controls and left visibility panel |
| Visual treatment | White/gray panels, thin gray borders, large shadow, black actions; reset view is red | Workspace gradient, 2px toolbar borders, green and blue authoring actions; IFC dialog uses thin gray borders, shadow and rounded camera controls |
| Loading | Dark translucent overlay with spinner and model-loading text | White translucent overlay with environment-loading text |
| Feedback | No shared toast in editor route | App-local ToastNotification in workspace and IFC dialog |
| Responsive concerns | Fixed canvas height/menu offsets and menu footprint require viewport testing | Long toolbar lacks wrapping at its inner row; fixed dialog size and dense footer require mobile/tablet testing |
| Keyboard/accessibility concerns | Several buttons remove outlines; menu icon lacks accessible label and expanded-state attributes | Custom div-based IFC modal has no native dialog/focus containment in this component; close icon lacks accessible label; several controls remove outlines |

### Configuration-only UI inventory

All paths below are under `apps/editor-cza/src/components/editor/`.

| Component | Role / interactions |
| --- | --- |
| `GroupsCard.vue` | Group list, selection, add/edit/delete |
| `ComboCard.vue` | Options for selected group; add/edit/delete |
| `PlantsCard.vue` | Selections, add/edit/delete, IFC opening, image upload and file status |
| `modals/GroupEditor.vue` | Group label and tag assignment |
| `modals/ComboEditor.vue` | Label, associated identifier and compatibility |
| `modals/SelectionEditor.vue` | Label/description, KBRS constraints, tags, area/cost, identifier and group/option associations |
| `modals/BaseModelEditor.vue` | Base IFC reference, area, value, cost and residents |
| `modals/TagsManager.vue` | Load/create/delete project tags with category/scope |
| `modals/IfcEditor.vue` | Embedded IFC viewing and asset preparation |

Workspace toolbar: load JSON, download JSON, define base IFC, upload base image, configure base house, manage tags, publish project. JSON uses `{ data, selections }`; server publication uses CustomizationSchema with `{ groups, selections, projectId, ... }`. Preserve this explicit conversion if workflows are extracted.

## 5. Behavioral risks to resolve before merging implementations

1. **Export semantics:** importing a local IFC in the customer viewer does not update `projectFileUrl`; “Exportar Modelo” still points at the original server IFC. Decide whether export means original asset or currently loaded asset.
2. **Lifecycle ownership:** customer route lacks scene disposal; configuration cleanup only runs through `handleClose`, without an unmount hook. Configuration creates a ResizeObserver on renderer reattachment without retaining it for disconnection. Its gizmo returns cleanup, but the stored callback is not invoked by the shown disposal path. Test repeated open/close, route exit and project switching.
3. **Selection/project changes:** customer snapshots selection ID during setup and loads on mount without a project/selection watcher. Configuration `checkBaseFile` does not clear previous base-file flags in every missing-project/error path. Specify reset/cancellation behavior before sharing state.
4. **Capture policy:** choose PNG naming/MIME, framing, resolution, colors, download versus upload, and whether hidden geometry should remain hidden. Configuration currently passes an empty capture hidden-ID option while visibility is controlled separately in the scene. Do not assume either implementation defines the desired shared behavior.
5. **Area meaning:** the configuration calculation sums upward slab triangles near `y < 0.1`, falling back to X/Z bounding-box area. Embedded IFC quantity area is logged but not used in the return value. Visible-only slab calculation can still fall back to whole-model bounds. Validate multi-storey/elevated models and units before treating it as canonical area.
6. **Draft/persistence boundaries:** group/selection mutation, base metadata saves, tag CRUD, asset uploads and “Publicar Projeto” have different persistence timing. A shared-looking Save action must not obscure that distinction.
7. **Failure and busy states:** customer initial protected-file fetch has no inline recovery; configuration capture occurs before its upload try/finally. Define operation states and restoration for errors, cancelled imports and repeated clicks.

These are source-level findings and review targets, not claims of reproduced browser failures.

## 6. Proposed unification boundaries (not implemented)

| Layer | Candidate responsibility | Keep app-owned |
| --- | --- | --- |
| Shared IFC runtime, e.g. `packages/ifc` | Instance-scoped scene ownership, loading, plans, camera/gizmo, visibility, capture result, cleanup; area as optional capability | Project/store access, auth, API calls, filename policy, publication |
| Shared Vue viewer shell | Canvas host, loading/error/empty states, toolbar, level selector and capability-driven controls; page and dialog layouts | Which capabilities are exposed and what their actions mean |
| Existing `@cza/ui` | Buttons, fields, dialogs, toast presentation, focus treatment and design tokens | Authoring data and project-specific forms |
| Configuration controller/composable | Extract workspace orchestration from EditorView; explicit drafts, publication and asset management | Remains configuration-only unless another app needs the same workflow |
| App adapters | Customer selection loading/download; configuration asset loading/upload and area propagation | Separate permissions and persistence rules |

Prefer one shared engine and viewer with explicit capabilities over a giant shared EditorView with app-name conditionals. The configuration engine is richer, but should be reconciled feature by feature rather than copied wholesale.

## 7. Next steps and acceptance evidence

- [x] Map source-level MVC ownership and route/dialog composition.
- [x] Inventory UI and core behavior differences.
- [ ] Capture both viewers using the same IFC, level, viewport and camera position; include configuration workspace and dialogs.
- [ ] Agree on customer versus authoring capabilities, export semantics, capture policy and area semantics.
- [ ] Record baseline behavior: import/cancel/failure, initial missing file, project changes, levels, camera reset, hidden geometry, capture, upload, repeated mount/unmount.
- [ ] Extract shared runtime with lifecycle and adapter contracts, then adopt incrementally.
- [ ] Apply shared UI patterns to the viewer and configuration workspace while preserving approved task differences.
- [ ] Verify desktop/tablet/mobile, keyboard focus/Escape/restoration, loading/error/empty/busy states and authenticated workflows.

Existing tests found in the inspected frontend test directories cover editor route shell preservation, redirects and journey handoff. They do not establish parity of real IFC rendering, capture, area or WebGL cleanup. No application files were changed and no tests were run for this documentation-only mapping.
