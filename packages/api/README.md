# @cza/api

One backend contract and HTTP implementation for dashboard, editor, and sistema.
The package has no Vue, Pinia, router, or Vite dependency. Each application owns
its environment configuration and auth store; `src/api/axios.ts` is a thin adapter.

Import individual operations from domain subpaths so bundlers can remove unused
operations. There is deliberately no root barrel or global client singleton.

```ts
import { createApiClient } from "@cza/api/client";
import { fetchUserProjects } from "@cza/api/projects";
import type { ProjectResponse } from "@cza/api/types";

const client = createApiClient(baseURL, () => authStore);
const projects: ProjectResponse[] = await fetchUserProjects(client.api, userId);
// Close the cross-tab channel when disposing the app/client.
client.dispose();
```

Available subpaths: `client`, `refresh`, `types`, `auth`, `users`, `invitations`,
`recovery`, `projects`, `selections`, `files`, `stats`, `telemetry`, `tags`, `setup`.
All operation functions take an Axios instance first and return the response body
(or `void` for operations without a response). App adapters bind the client once
and retain existing call signatures. File downloads return `Blob`; object URLs
created by `fetchProtectedFileUrl` must be revoked by the caller.

The transport supplies credentials, the backend's `X-Requested-With` header,
bearer injection for protected routes, one retry after a 401, and concurrent
refresh coordination. Stores use `coordinatedRefresh` for bounded 409 retries
and Web Locks around refresh-cookie rotation. Public route matching follows
backend paths and registration HTTP methods, not UI routes or URL substrings.

## Contract sources

Checked against `cza_terminal/src/main/java/com/cza/cza_terminal`:

| Domain                  | Controller / response source                                                                                              |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Authentication          | `controller/user/UserAuthController`, `dto/response/user/LoginResponse`, `dto/response/util/UserInfo`                     |
| Users and setup         | `controller/user/UserManagementController`, `dto/response/user/UserResponse`, `dto/SetupStatusResponse`                   |
| Invitations             | `controller/user/UserRegistrationController`, `dto/response/user/InvitationResponse`                                      |
| Recovery                | `controller/user/UserPasswordRecoveryController`, `dto/response/user/PasswordRecoveryResponse`, `TokenValidationResponse` |
| Projects and selections | `controller/ProjectController`, `dto/response/PartialProjectResponse`, `dto/request/CustomizationSchemaRequest`           |
| Files                   | `controller/FileController`, `dto/response/FileResponse`                                                                  |
| Statistics              | `controller/StatsController`, `entity/PlatformStatistics`                                                                 |
| Telemetry               | `controller/TelemetryController`, `dto/request/CreateTelemetryRequest`, `dto/response/TelemetryDataResponse`              |
| Tags                    | `controller/TagController`, `dto/response/TagResponse`                                                                    |
| Public routes           | `shared/config/SecurityConfig`                                                                                            |

Notable contracts: recovery validation is a bare boolean at
`/api/recovery/v1/validate`; token details contain a nullable recovery response;
login and refresh both return `{ accessToken, user }`; user updates return a user;
project deletion consumes plain text, while user deletion consumes
`{ verificationCode }`; project update requires `name`; statistics use `lastUpdate`.
There is no `/api/projects/v1/{id}/files` route. The unused prototype client and
store actions for that route were removed rather than exposing a nonexistent API.

When the backend changes, update this package and its contract tests together.
Do not introduce app-specific copies of request/response interfaces.

```sh
pnpm --filter @cza/api check-types
pnpm --filter @cza/api test:unit
```

The contract tests use Axios adapters; they do not require a running backend.
