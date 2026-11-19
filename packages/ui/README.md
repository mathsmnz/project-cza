# CZA shared UI foundations

`@cza/ui` is the shared Vue design-system package for the monorepo. Reusable presentation, interaction behavior, and tokens belong here; app stores, routing, APIs, business types, and workflow composition stay in their apps. All three apps consume this package on eligible screens.

The editor screens are now included through Step 3 of `EDITOR_UNIFICATION_PLAN.md`. Both reuse the viewer layout, level selector, controls and shared headers. Configuration retains its workspace and authoring dialogs; customer retains its viewing workflow. IFC behavior lives in `@cza/ifc`, while stores, API requests and file destinations stay app-owned.

## Consumption

Declare `"@cza/ui": "workspace:*"` in the consuming app's dependencies, then import the components you use:

```ts
import {
  UiButton,
  UiField,
  UiDialog,
  UiFeedback,
  UiPagination,
  UiToast,
} from "@cza/ui";
```

Import styles explicitly once in the adopting app:

```ts
import "@cza/ui/styles.css";
```

Importing components does not automatically load CSS. Styles contain namespaced token variables and opt-in `cza-*` selectors, with no global element resets or font loading. The package does not require Tailwind.

This private workspace package exports Vue SFC and TypeScript source. Consumers must compile Vue SFCs, as the existing Vite apps do. Vue 3.5+ is a peer dependency; the package does not bundle a separate runtime. Its `build` task type-checks source without generating a `dist` directory. Turbo follows the dashboard's workspace dependency for build ordering and cache invalidation.

## Editor presentation

- Header/project-selection presentation follows the legacy design by user request: `UiPublicHeader legacy` restores header spacing/colors, and `UiProjectDropdown` provides the compact name/chevron menu or `prominent` Preflight presentation. It takes `projects`, `selectedId`, emits `select`, and supports keyboard navigation, dismissal and focus restoration. Confirmation policies remain in app wrappers.

- `UiViewerLayout`: `loading` prop; `viewport` and `controls` slots. Place the app-owned canvas mount element with `class="cza-viewer-canvas"` in the viewport slot. Controls occupy a separate sidebar on desktop and follow the canvas below 768px. The parent must supply a constrained height.
- `UiViewerControls`: `plans: readonly { id, name }[]`, `modelValue: string`, `disabled`, and `update:modelValue`. Its `actions` and default slots keep app-specific operations local. Empty plans disable the select and display an associated hint; selecting a level does not invoke engine behavior inside this package.
- `UiPanel`: title, default content and optional footer slots for workspace cards.
- `UiDialog`: optional `size="wide|viewer"`; default sizing remains unchanged. The viewer variant contains a flexing viewer layout.
- `UiToast`: `inline` keeps notifications inside a modal's top layer. Default notifications still teleport to the body.

## Tokens

User-reviewed direction: structural outlines use `--cza-border-width: 2px` and `--cza-border-strong: #171717`. Preserve spacious layouts while keeping headers, cards, controls, and major dividers clearly defined. The lighter border token remains for inner table rules and small separators.

White surfaces, `#fafafa` backgrounds, `#171717` ink, `#525252` muted text, and `#d4d4d4` borders. Red and green convey error and success. Existing Montserrat typography uses 12px small text, 14px body/labels, 20px dialog headings, and 16px input text to avoid mobile input zoom. Spacing steps: 4/8/12/16/24/32px. Controls are at least 44px tall. These working values still need rendered visual review.

## Buttons

`UiButton`: `variant="primary|secondary|quiet|danger"`, `type`, `busy`, and `disabled`. Defaults to `type="button"`. Busy buttons show a spinner, expose `aria-busy`, and disable activation. Native attributes and listeners pass through. Name icon-only controls with `aria-label`. Use danger for destructive confirmations.

## Fields

`UiField` generates unique IDs and associates labels, hints, and validation messages with native controls:

```vue
<UiField
  v-slot="field"
  label="Nome"
  hint="Nome exibido no projeto"
  :error="nameError"
  required
>
  <input :id="field.id" v-model="name" class="cza-control"
    :required="field.required" :aria-describedby="field.describedBy" :aria-invalid="field.invalid" />
</UiField>
```

Use the same slot properties with `textarea` or `select` and real `option` elements. Keep browser validation, keyboard navigation, and autofill. Use fieldset/legend for checkbox groups. Never use placeholders as the only labels.

## Tables and pagination

Use `cza-table-scroll` on a focusable wrapper with `role="region"` and an accessible label, and `cza-table` on a native table. Keep `thead`, `tbody`, and `th scope="col"`. Allow horizontal scrolling on narrow screens. `ProjectsTable.vue` is the reference implementation.

`UiPagination` accepts zero-based `page`, `totalPages`, displayed `count`, and `busy`; emits `change` with the destination page. The parent owns fetching. Label current-page search explicitly; pagination does not provide server-side search.

## Feedback

`UiFeedback`: title, optional description, and `empty|loading|error|success|info` mode. Errors use `role="alert"`; other feedback uses `role="status"`. Text conveys meaning independently of color. Add supported retry actions through the default slot.

`UiToast` accepts `show`, `message`, `mode="success|error|alert"`, and `duration`, and emits `close`. It appears at the bottom right, wraps long messages, pauses dismissal on hover or keyboard focus, and supports `:duration="0"` for persistent feedback. Timers are cleaned up on unmount. Queue/store management belongs to the consuming app. A native dialog is above background toasts: show request errors inside the dialog, not solely in a toast.

## Dialogs

Mount `UiDialog` conditionally with a title, and unmount on `close`. It uses native `showModal()` for background inertness and focus containment, focuses the title initially, and restores focus to a connected opener. Escape and close request dismissal unless busy. Clicking the backdrop does not discard forms.

Place a form in the default slot; use `cza-dialog-body` and `cza-dialog-actions` for content and footer. Pass busy during pending requests, disable cancellation/submission, guard duplicate requests, and show errors inline. Dialogs scroll within the viewport. Avoid nested dialogs.

## Adoption and verification

### Shared public pages

- `UiLanding`: image URL, imageAlt, title, summary, description, optional credit, and an `action` slot. Pass public assets as runtime URLs (for example `/casa.png`). The app supplies its own router link.
- `UiLoginForm`: accepts `busy` and `error`, manages labeled email/password inputs, and emits `submit` with `{ email, password }`. Authentication, safe redirects, and request state belong to the app adapter.
- `UiInfoPage`: title, optional eyebrow, and a default content slot.
- `UiPublicHeader`: brand, links, and account slots; app routing and account state stay outside the package.
- `UiAccountIdentity`: `name` and optional `image`; shared avatar/name presentation with an initial fallback. Place it in the header account slot; project selectors and account actions remain app-owned.

Dashboard and configuration pages share these presentations. Run `pnpm --filter editor-cza test:unit` and `pnpm --filter editor-cza build` for the second consumer, including route-isolation and authentication-adapter coverage.

Projects search, table actions, pagination, empty/loading feedback, and create/edit/delete dialogs consume these foundations. Dashboard notifications use the same feedback pattern. Phase three extends these patterns across the remaining dashboard routes.

Run `pnpm --filter @cza/ui test:unit` and `pnpm --filter @cza/ui build` for shared-component tests and type-checking. Run `pnpm --filter dashboard-cza test:unit` and `pnpm --filter dashboard-cza build` for project integration and the consuming production app. Keep reusable behavior tests in this package and business workflow tests in the app.

Tests cover component behavior in JSDOM; dialog top-layer behavior is mocked. Browser review must separately verify focus containment, background inertness, Escape, focus restoration, mobile layout, long content, and toast behavior. Build and unit-test success do not replace visual verification.

## Tabs and layout patterns

`UiTabs` accepts `v-model`, an `items` array of `{ value, label }`, a required accessible `label`, and an optional `panelId`. It provides roving focus and ArrowLeft/ArrowRight/Home/End navigation. Connect `panelId` to the consuming screen's `role="tabpanel"` container and give that panel an accessible name. The app owns data loading and panel content.

Reusable opt-in layout classes include `cza-card`, `cza-auth-page`, `cza-auth-card`, and `cza-nav-link` / `cza-nav-link--active`. Styles live in the CSS `components` layer so consuming utility classes can override responsive layout without specificity hacks. No additional styling is applied to other apps until they opt in.

## Customer journey adoption

`sistema-cza` uses the shared public-page components and controls. `cza-choice` / `cza-choice--selected` provide neutral outlined choice panels; `cza-section-header` and `cza-section-footer` define strong panel dividers. These are opt-in classes, including when used on sticky controls. Selection algorithms, project stores, preview rendering, telemetry, and costs stay app-specific.

The customer app preserves its original navbar and layout on the excluded editor route. Run `pnpm --filter sistema-cza test:unit --run` and `pnpm --filter sistema-cza build` to verify the consumer. Browser review of authenticated preview/fullscreen flows remains separate from component tests.

## Navigation drawer

`UiNavigationDrawer` accepts optional `title` (default “Navegação”) and `desktopMinWidth` (default 768), emits `close`, and renders navigation in its default slot. Mount it only while open and unmount on `close`. It uses `UiDialog` for native modal behavior and focus restoration, and requests dismissal at the desktop breakpoint. Keep a separate CSS-hidden desktop navigation surface. `UiDialog` forwards native attributes and variant classes to its dialog element.

Drawer tests mock the native top layer. Real-browser focus containment, background inertness, breakpoint resizing, and long navigation content still require rendered review.
