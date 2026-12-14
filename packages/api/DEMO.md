# Demo mode

From the monorepo root:

```sh
pnpm dev:demo
pnpm build:demo
```

For one app: `pnpm --filter dashboard-cza dev --mode demo` (also works with
`editor-cza` and `sistema-cza`). Preview the built app with its normal `preview` command.

Alternatively set `VITE_DEMO_MODE=true` in the app's `.env.local`, or in the
environment before starting Vite/building. Only the exact value `true` enables
demo mode. This is a Vite build-time flag: changing a deployment environment
after building requires a rebuild. Normal builds use the backend by default.
An explicit environment value `VITE_DEMO_MODE=false` overrides `.env.demo`.

### Offline use

Customer telemetry stays in the page store in demo mode. Validation opens the
3D viewer without sending periodic updates or a completion request. The
dashboard displays its own seeded telemetry.


Install dependencies and prepare pnpm before disconnecting. Serve each built app
over localhost with its preview command. Opening index.html via file:// is not
supported. A local server must stay running. There is no service worker.
In demo mode, system fonts and account initials replace remote fonts and avatars.
The IFC viewer loads the installed web-ifc binaries from the build in all modes.
In the customer demo, opening /editor without a selection loads the base model.

Recommendations use the current catalog, tags and constraints, with the Java
service's default weights and Jaccard scoring. Recommendation settings and
versioned customer designs (including conflict handling) use the page's
simulated database. ARM uses the dashboard's bundled example rules.

### Data

Edit `packages/api/src/demo/seed.json` to provide the demo dataset. It contains
users, projects, customization schemas, tags, invitations, recoveries, telemetry,
and optional files. Inline text uses `projectId`, `fileName`, `content`, `type`;
bundled images use `asset` (a key in `src/demo/assets.ts`) and `size` instead of
`content`. Keep IDs and references consistent.

The default project is **Farroupilha**, using all four groups and sixteen
selections from the workspace's `options.json` (original copied to
`src/demo/farroupilha-options.json`). All seventeen PNGs supplied in the CZA
workspace root are copied into `src/demo/assets/farroupilha`: `Original.png`
becomes `base.png`, and each configuration image (e.g. `AFIC01.png`) is mapped
by its label code to the corresponding selection-ID filename.
Vite bundles these assets for every demo app; image requests load the bundled
asset and cache its Blob in memory. Uploads override that Blob until reload.

All sixteen configurations have a bundled image and `hasImage: true`.
Seventeen IFC models are also bundled: `CASA_HIS2.ifc` becomes `base.ifc`, and
`CASA_HIS_<code>.ifc` maps to each selection-ID filename. AFCC02 uses
`CASA_HIS_AFCC02(1).ifc`, verified to differ from AFCC01; the canonical AFCC02
source was byte-identical to AFCC01.
All selection IFC flags are true and the project points to `base.ifc`.
Models are fetched only when requested, then cached in the page's memory.

The demo also includes 17 versioned JSON files with 86 named spaces. Each file
is requested by project, model name and IFC hash when the spaces panel opens.
See [Farroupilha review and regeneration](../../docs/ifc/CACHE_AMBIENTES.md#farroupilha).

The dashboard includes synthetic data: six users, five invitations, five password
recovery requests, and twelve telemetry sessions spanning all three journey
statuses. Emails use `example.com`; no emails are sent. Pending recovery expiry
dates are renewed when the page starts, and links use the current origin.
Statistics count the bundled models and images, including their actual sizes.

Base fields were copied read-only from the local PostgreSQL `cza` database on
2026-11-19, project `723b9c68-5940-450f-8e89-d6377e7d7938` (Farroupilha):
`baseCost: 105569.52`, `baseValue: 1806.46`, `baseArea: 58.44`,
`baseResidents: 4`, `baseIfcFileId: "base.ifc"`. This is a bundled snapshot,
not a live database connection. The source row was last updated 2026-11-09.
The demo now has 16 project-specific FUNCTIONAL tags inferred from the supplied
plans, configuration descriptions, and the ODS naming vocabulary. Unresolved
original tag IDs are replaced in the seed; the original options snapshot is intact.
Tags cover expansion direction, garage position, enlarged rooms, additional rooms,
external room access, kitchen integration, dining space, separate service area,
preserved lateral setback, and combined expansions. Sample telemetry uses these IDs.
The customer app resolves tag IDs to their Portuguese names.

ODS abbreviations are interpreted by full configuration name: A = ampliação,
F = frontal, L = lateral, P = posterior, G = garagem, I = integrada, R = recuo.
C is contextual: central in ALC, completa in AFIC, and central/completa in AFCC.
01/02 denote variants, not quantities. "Integrada" in a code does not by itself
mean an open-plan room. No accessibility, structural, lighting, or ventilation
claims are inferred. Hard constraints and compatibility rules remain separate.
Selection costs, constraints, IDs, and compatibility rules are retained.
Areas are recalculated from the bundled models using the same ground-floor
calculator as the editor: sum horizontal upward IFCSLAB/FLOOR surfaces at the
lowest floor level, with 1 mm tolerance. Roofs and upper slabs are excluded.
This is modeled slab surface area, not net usable room area or a polygon union;
overlapping slabs would count twice. Models without measurable FLOOR surfaces
report an error instead of substituting a bounding rectangle. Hidden ground
slabs do not cause visible-only calculations to switch to upper slabs.
The base measures 58.44 m²; AFCC01 and AFCC02 each measure 99.68 m² despite their
different model files. `src/demo/area-measurements.json` records source hashes,
previous values, and results. Run `node packages/ifc/scripts/audit-demo-areas.cjs`
from the monorepo root to audit the files again without modifying the seed.
Do not put private data in this file: demo fixtures are public build assets.

The first seeded user is automatically available through silent authentication.
After logging out, sign in with `demo@example.com` and any nonempty password.
The confirmation code for deleting users/projects is `DEMO` (also shown by the
normal confirmation-key action). Invitations and password recovery are simulated;
no email is sent and no real passwords are stored or checked.

All API reads and writes, including file uploads, use memory in the current page.
Navigating Vue routes preserves changes; reloading restores the JSON seed.
Separate apps/tabs each have their own copy: changes are not synchronized between
dashboard, editor, and customer tabs. The simulated API and authentication are in memory. The customer UI keeps its profile and latest draft under separate demo keys in localStorage. After reload, the draft can be saved again as a new simulated design. Unsupported API routes fail locally
with 501 rather than falling back to HTTP. Normal backend/auth behavior is retained
when the flag is off. The demo banner identifies this mode in every app.
