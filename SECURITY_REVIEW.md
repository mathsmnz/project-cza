# Defensive security review

Review date: 2026-08-13

## Scope

This review covers the three Vue/Vite frontends in this repository. The API implementation,
infrastructure, identity provider, and production Vercel configuration were not available, so
server-side authorization and cookie behavior could not be verified here.

## Hardening implemented

- Login redirects now accept only same-origin application paths.
- API clients reject absolute request URLs, reducing the risk of forwarding bearer tokens to an
  unexpected origin.
- Invitation and recovery tokens used as URL path segments are encoded.
- Login credentials, passwords, invitation tokens, and recovery tokens are no longer included in
  application console logs or raw Axios error logs on sensitive flows.
- Recovery and activation tokens are removed from the address bar after they are consumed.
- Vercel responses now set clickjacking, MIME-sniffing, referrer, HSTS, permissions, and baseline
  Content Security Policy headers.

## Open: dependency advisories

`pnpm audit --prod` reported 105 advisories: 2 critical, 48 high, 51 moderate, and 4 low. The most
important affected packages and minimum patched versions reported by the registry are:

| Package | Minimum patched version | Notes |
| --- | ---: | --- |
| `fast-xml-parser` | `5.7.0` | Critical parser issues are fixed by 4.5.5; 5.7.0 also fixes the reported XMLBuilder issue. Test IFC/XML behavior when crossing the major version. |
| `axios` | `1.18.0` | Direct dependency in all three apps. |
| `vite` | `7.3.2` | Development-server and source-map path traversal advisories. |
| `rollup` | `4.59.0` | Arbitrary file write advisory. |
| `tar` | `7.5.21` | Multiple extraction and denial-of-service advisories. |
| `turbo` | `2.9.14` | Local code execution and login callback advisories. |
| `postcss` | `8.5.23` | Source-map disclosure and CSS serialization advisories. |
| `follow-redirects` | `1.16.0` | Cross-domain authentication-header leak. |
| `form-data` | `4.0.6` | Multipart CRLF injection. |
| `yaml` | `2.8.3` | Deep-nesting stack overflow. |

The dashboard also declares `jsonwebtoken`, but no source file imports it. Remove it rather than
shipping JWT verification code to the browser.

Package and lockfile updates were intentionally not left half-applied: Windows had
`apps/dashboard-cza/node_modules/jsonwebtoken` locked, pnpm's temporary lockfile disappeared during
the lockfile-only fallback, and Vite could not clear a locked `dist/assets` directory. Close any
process holding those paths, then update the manifests and lockfile together and rerun the audit.

## Required server-side verification

- Enforce project, file, user, invitation, recovery, and admin authorization on every API endpoint.
  Route guards and hidden UI elements are not security boundaries.
- Set the refresh cookie as `HttpOnly`, `Secure`, and an appropriate `SameSite` value; restrict its
  path and rotate/revoke it after use.
- Use an exact CORS origin allowlist with credentials. Do not combine credentials with a wildcard
  origin.
- Add CSRF protection to cookie-authenticated state-changing endpoints if `SameSite` alone does not
  cover the deployment topology.
- Rate-limit login, password recovery, invitation validation, activation, and confirmation-key
  endpoints. Keep public recovery responses uniform to prevent account enumeration.
- Make invitation and recovery tokens random, short-lived, one-time use, stored as hashes, and
  invalidated atomically.
- Validate uploads by size and content, scan untrusted files, generate server-side storage names,
  and set safe download content types and dispositions.
- Replace the baseline CSP with a full `default-src`/`script-src`/`connect-src` policy after the
  production API, worker, font, image, and blob origins are inventoried and tested.

## Verification performed

- Redirect sanitizer assertions passed for same-origin, absolute, protocol-relative, backslash,
  script-scheme, array, and null inputs.
- All three `vercel.json` files parse as valid JSON.
- `git diff --check` passed.
- The Sistema production build transformed 139 modules before the existing locked output directory
  prevented Vite from clearing `dist/assets`.
