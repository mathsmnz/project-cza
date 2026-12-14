import { AxiosError, AxiosHeaders, type AxiosAdapter } from "axios";
import type { CustomerDesign, UpdateCustomerDesignRequest } from "../designs";
import type { RecommendationConfigResponse } from "../recommendations";
import { defaultConfig, evaluate } from "./recommendations";
import seed from "./seed.json";
import { bundledAssets } from "./assets";
import type {
  CustomizationSchema,
  ProjectResponse,
  UserResponse,
  TagResponse,
  InvitationResponse,
  PasswordRecoveryResponse,
  TelemetryData,
} from "../types";

interface DemoInvitation extends InvitationResponse {
  token: string;
  role: UserResponse["role"];
  projectIds: string[];
}
export interface DemoSeed {
  users: UserResponse[];
  projects: ProjectResponse[];
  schemas: CustomizationSchema[];
  tags: TagResponse[];
  invitations: DemoInvitation[];
  recoveries: PasswordRecoveryResponse[];
  telemetry: TelemetryData[];
  /** Inline text or a key in the bundled image manifest. */
  files: {
    projectId: string;
    fileName: string;
    content?: string;
    asset?: string;
    size?: number;
    type: string;
  }[];
}

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const now = () => new Date().toISOString();
const expiry = () => new Date(Date.now() + 86400000).toISOString();
const id = () => crypto.randomUUID();
const localLink = (path: string) =>
  new URL(
    path,
    typeof location === "undefined" ? "http://demo.local" : location.origin,
  ).href;

/** Disposable database. Only bundled static assets are fetched; never the backend. */
export function createDemoAdapter(
  initial: DemoSeed = seed as DemoSeed,
): AxiosAdapter {
  const db = clone(initial);
  const configs = new Map<string, RecommendationConfigResponse>();
  const designs = new Map<string, CustomerDesign>();
  for (const invitation of db.invitations) {
    invitation.registrationLink = localLink(
      `/activate?token=${encodeURIComponent(invitation.token)}`,
    );
  }
  for (const recovery of db.recoveries) {
    recovery.resetLink = localLink(
      `/password?token=${encodeURIComponent(recovery.token)}`,
    );
    if (recovery.status === "PENDING") recovery.expiryDate = expiry();
  }
  const files = new Map<string, Blob | { url: string; size: number }>(
    db.files.map((file) => [
      `${file.projectId}/${file.fileName}`,
      file.asset
        ? { url: bundledAssets[file.asset] ?? "", size: file.size ?? 0 }
        : new Blob([file.content ?? ""], { type: file.type }),
    ]),
  );
  let currentUserId: string | null = db.users[0]?.id ?? null;
  const importedHashes = new Map<string, string>();

  return async (config) => {
    const method = (config.method ?? "get").toUpperCase();
    const url = new URL(config.url ?? "/", "http://demo.local");
    const path = url.pathname.replace(/\/$/, "");
    const parts = path.split("/").filter(Boolean).map(decodeURIComponent);
    const params = new URLSearchParams(url.search);
    Object.entries(config.params ?? {}).forEach(([key, value]) =>
      params.set(key, String(value)),
    );
    const body =
      typeof config.data === "string" &&
      config.headers.getContentType()?.toString().includes("json")
        ? JSON.parse(config.data)
        : (config.data ?? {});
    const response = (data: unknown, status = 200) => ({
      data: data instanceof Blob ? data : clone(data ?? null),
      status,
      statusText: status < 400 ? "OK" : "Demo request failed",
      headers: new AxiosHeaders(),
      config,
    });
    const fail = (status: number, message: string): never => {
      throw new AxiosError(
        message,
        status >= 500 ? "ERR_BAD_RESPONSE" : "ERR_BAD_REQUEST",
        config,
        undefined,
        response({ status: "ERROR", code: "DEMO_ERROR", message }, status),
      );
    };
    const required = <T>(value: T | undefined): T =>
      value ?? fail(404, "Demo resource not found");
    const page = <T extends object>(items: T[]) => {
      const number = Math.max(0, Number(params.get("page")) || 0);
      const size = Math.max(1, Number(params.get("size")) || 10);
      const [field, direction] = (params.get("sort") ?? "name,asc").split(",");
      const sorted = [...items].sort(
        (a, b) =>
          String(a[field as keyof T] ?? "").localeCompare(
            String(b[field as keyof T] ?? ""),
          ) * (direction === "desc" ? -1 : 1),
      );
      const content = sorted.slice(number * size, (number + 1) * size);
      const sort = { sorted: true, unsorted: false, empty: false };
      return {
        content,
        totalElements: items.length,
        totalPages: Math.ceil(items.length / size),
        number,
        size,
        numberOfElements: content.length,
        first: number === 0,
        last: (number + 1) * size >= items.length,
        empty: content.length === 0,
        sort,
        pageable: {
          sort,
          offset: number * size,
          pageNumber: number,
          pageSize: size,
          paged: true,
          unpaged: false,
        },
      };
    };
    const auth = () => {
      const user = db.users.find((u) => u.id === currentUserId);
      if (!user)
        return fail(401, "Sign in with demo@example.com and any password");
      // Display-only token; it is never sent to a server or persisted.
      const payload = btoa(
        JSON.stringify({
          sub: user.email,
          role: [user.role.toLowerCase()],
          exp: Math.floor(Date.now() / 1000) + 86400,
        }),
      );
      return {
        accessToken: `eyJhbGciOiJub25lIn0.${payload}.demo`,
        user: { ...user, lastname: user.lastName },
      };
    };

    if (path === "/api/auth/v1/login" && method === "POST") {
      currentUserId = required(
        db.users.find(
          (u) => u.email.toLowerCase() === String(body.email).toLowerCase(),
        ),
      ).id;
      return response(auth());
    }
    if (path === "/api/auth/v1/refresh" && method === "POST")
      return response(auth());
    if (path === "/api/auth/v1/logout" && method === "POST") {
      currentUserId = null;
      return response(null);
    }
    if (path === "/api/users/v1/management/setup/status" && method === "GET")
      return response({ initialized: true, secretRequired: false });

    if (path === "/api/projects/v1") {
      if (method === "GET") return response(page(db.projects));
      if (method === "POST") {
        const project: ProjectResponse = {
          ...body,
          id: id(),
          userIds: body.userIds ?? [],
          createdAt: now(),
          updatedAt: now(),
        };
        db.projects.push(project);
        return response(project, 201);
      }
    }
    if (parts.slice(0, 3).join("/") === "api/projects/v1" && parts[3]) {
      const project = required(db.projects.find((p) => p.id === parts[3]));
      if (parts.length === 4 && method === "GET") return response(project);
      if (
        (parts.length === 4 || parts[4] === "base-model") &&
        method === "PUT"
      ) {
        Object.assign(project, body, { id: project.id, updatedAt: now() });
        return response(project);
      }
      if (parts.length === 5 && parts[4] === "recommendation-config") {
        const cfg = configs.get(project.id) ?? defaultConfig(project.id);
        if (method === "GET") return response(cfg);
        if (method === "PUT") {
          const {
            aestheticWeight,
            functionalWeight,
            interventionPenalty,
            interventionAcceptanceBonus,
          } = body;
          const weights = {
            aestheticWeight,
            functionalWeight,
            interventionPenalty,
            interventionAcceptanceBonus,
          };
          if (Object.values(weights).some((n) => !Number.isFinite(n) || n < 0))
            fail(400, "Pesos inválidos");
          const updated = { ...cfg, ...weights };
          configs.set(project.id, updated);
          return response(updated);
        }
      }
      if (
        parts.length === 5 &&
        parts[4] === "recommendations" &&
        method === "POST"
      ) {
        const selections =
          db.schemas.find((s) => s.projectId === project.id)?.selections ?? [];
        return response(
          evaluate(
            project,
            selections,
            db.tags,
            configs.get(project.id) ?? defaultConfig(project.id),
            body,
          ),
        );
      }
      if (parts[4] === "designs" && parts.length <= 6) {
        const userId =
          currentUserId ?? fail(401, "Entre para acessar os projetos salvos.");
        const owned = (d: CustomerDesign) =>
          d.projectId === project.id && d.userId === userId;
        const designId = parts[5];
        if (!designId && method === "GET")
          return response(
            [...designs.values()]
              .filter(owned)
              .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
          );
        const previous = designId ? required(designs.get(designId)) : undefined;
        if (previous && !owned(previous))
          fail(404, "Projeto salvo não encontrado");
        if (previous && method === "DELETE") {
          designs.delete(previous.id);
          return response(null, 204);
        }
        if (
          (!previous && method === "POST") ||
          (previous && method === "PUT")
        ) {
          const request: UpdateCustomerDesignRequest = body;
          if (
            previous &&
            !request.forceOverwrite &&
            request.expectedVersion != null &&
            request.expectedVersion !== previous.version
          ) {
            const message = "A versão salva foi alterada.";
            throw new AxiosError(
              message,
              "ERR_BAD_REQUEST",
              config,
              undefined,
              response(
                {
                  code: "DESIGN_VERSION_CONFLICT",
                  message,
                  onlineDesign: previous,
                },
                409,
              ),
            );
          }
          if (!request.name?.trim()) fail(400, "Informe um nome");
          const timestamp = now();
          const design: CustomerDesign = {
            id: previous?.id ?? id(),
            projectId: project.id,
            userId,
            name: request.name.trim(),
            status: request.status?.trim() || previous?.status || "DRAFT",
            version: previous ? previous.version + 1 : 0,
            selectionId: request.selectionId ?? null,
            selectedGroups: request.selectedGroups ?? [],
            selectedCombos: request.selectedCombos ?? [],
            profileData: request.profileData ?? {},
            totalCost: request.totalCost ?? null,
            totalArea: request.totalArea ?? null,
            createdAt: previous?.createdAt ?? timestamp,
            updatedAt: timestamp,
          };
          designs.set(design.id, design);
          return response(design, previous ? 200 : 201);
        }
      }
      if (parts[4] === "selections") {
        if (method === "GET")
          return response(
            db.schemas.find((s) => s.projectId === project.id) ?? null,
          );
        if (method === "PUT") {
          const schema = {
            ...body,
            id: body.id ?? id(),
            projectId: project.id,
          };
          db.schemas = db.schemas.filter((s) => s.projectId !== project.id);
          db.schemas.push(schema);
          return response(schema);
        }
      }
      if (parts[4] === "delete" && method === "POST") {
        if (body !== "DEMO") fail(400, "Use confirmation code DEMO");
        configs.delete(project.id);
        for (const design of designs.values())
          if (design.projectId === project.id) designs.delete(design.id);
        db.projects = db.projects.filter((p) => p.id !== project.id);
        db.schemas = db.schemas.filter((s) => s.projectId !== project.id);
        db.tags = db.tags.filter((t) => t.projectId !== project.id);
        for (const key of files.keys())
          if (key.startsWith(`${project.id}/`)) files.delete(key);
        return response(null);
      }
    }

    const invitationsPath = "/api/users/v1/registration/invitations";
    if (path === invitationsPath) {
      if (method === "GET") return response(page(db.invitations));
      if (method === "POST") {
        const token = id();
        const invitation: DemoInvitation = {
          ...body,
          token,
          status: "PENDING",
          registrationLink: localLink(`/activate?token=${token}`),
        };
        db.invitations.push(invitation);
        return response(invitation, 201);
      }
    }
    if (path.startsWith(`${invitationsPath}/`)) {
      const token = parts[5] === "invite" ? params.get("token") : parts[5];
      const invitation = required(
        db.invitations.find((i) => i.token === token),
      );
      if (method === "GET") return response(invitation);
      if (method === "DELETE") {
        db.invitations = db.invitations.filter((i) => i !== invitation);
        return response(null);
      }
      if (method === "PUT" && ["revoke", "refresh"].includes(parts[6] ?? "")) {
        invitation.status = parts[6] === "revoke" ? "REVOKED" : "PENDING";
        return response(invitation);
      }
    }
    if (
      parts.slice(0, 4).join("/") === "api/users/v1/registration" &&
      parts.length === 5 &&
      method === "POST"
    ) {
      const invitation = required(
        db.invitations.find(
          (i) => i.token === parts[4] && i.status === "PENDING",
        ),
      );
      const user: UserResponse = {
        id: id(),
        username: body.username,
        name: body.name,
        lastName: body.lastName,
        email: invitation.email,
        role: invitation.role,
      };
      db.users.push(user);
      for (const project of db.projects)
        if (invitation.projectIds.includes(project.id))
          project.userIds.push(user.id);
      invitation.status = "ACCEPTED";
      return response(user, 201);
    }
    if (path === "/api/users/v1" && method === "GET")
      return response(page(db.users));
    if (parts.slice(0, 3).join("/") === "api/users/v1" && parts[3]) {
      const user = required(db.users.find((u) => u.id === parts[3]));
      if (parts[4] === "key" && method === "GET") return response("DEMO");
      if (parts[4] === "projects" && method === "GET")
        return response(db.projects.filter((p) => p.userIds.includes(user.id)));
      if (parts.length === 4 && method === "GET") return response(user);
      if (parts.length === 4 && method === "PUT") {
        Object.assign(user, {
          username: body.username,
          name: body.name,
          lastName: body.lastName,
          email: body.email,
          role: body.userType,
        });
        return response(user);
      }
      if (parts[4] === "delete" && method === "POST") {
        if (body.verificationCode !== "DEMO")
          fail(400, "Use confirmation code DEMO");
        db.users = db.users.filter((u) => u !== user);
        db.projects.forEach((p) => {
          p.userIds = p.userIds.filter((uid) => uid !== user.id);
        });
        return response(null);
      }
    }

    if (path === "/api/tags" && method === "POST") {
      const tag = { ...body, id: id(), projectId: body.projectId ?? null };
      db.tags.push(tag);
      return response(tag, 201);
    }
    if (parts.slice(0, 2).join("/") === "api/tags") {
      if (
        method === "GET" &&
        ["global", "project", "all"].includes(parts[2] ?? "")
      )
        return response(
          db.tags.filter((t) =>
            parts[2] === "global"
              ? t.scope === "GLOBAL"
              : t.projectId === parts[3] ||
                (parts[2] === "all" && t.scope === "GLOBAL"),
          ),
        );
      if (method === "DELETE" && parts.length === 3) {
        required(db.tags.find((t) => t.id === parts[2]));
        db.tags = db.tags.filter((t) => t.id !== parts[2]);
        db.schemas.forEach((s) =>
          [...s.groups, ...s.selections].forEach((item) => {
            item.tags = item.tags?.filter((t) => t !== parts[2]);
          }),
        );
        return response(null);
      }
    }

    if (parts.slice(0, 3).join("/") === "api/files/v1") {
      if (
        method === "GET" &&
        parts.length === 6 &&
        parts[4] === "spaces" &&
        parts[5] === "archives"
      ) {
        required(db.projects.find((p) => p.id === parts[3]));
        const prefix = parts[3] + "/";
        const archives: string[] = [];
        for (const key of files.keys()) {
          if (!key.startsWith(prefix)) continue;
          const name = key.slice(prefix.length);
          const match = /^([^/]+)\.spaces-v1-([a-f0-9]{64})\.json$/.exec(name);
          if (!match) continue;
          const model = prefix + match[1] + ".ifc";
          const hash = importedHashes.get(model);
          if (files.has(model) && (!hash || hash === match[2]))
            archives.push(name);
        }
        return response(archives.sort());
      }
      if (method === "POST" && parts.length === 3 && body instanceof FormData) {
        const file = body.get("file");
        const projectId = String(body.get("projectId"));
        required(db.projects.find((p) => p.id === projectId));
        if (!(file instanceof File)) return fail(400, "A file is required");
        if (file.name.endsWith(".ifc") && crypto.subtle) {
          const digest = await crypto.subtle.digest(
            "SHA-256",
            await file.arrayBuffer(),
          );
          importedHashes.set(
            `${projectId}/${file.name}`,
            Array.from(new Uint8Array(digest), (n) =>
              n.toString(16).padStart(2, "0"),
            ).join(""),
          );
        }
        files.set(`${projectId}/${file.name}`, file);
        return response(
          {
            uniqueId: id(),
            fileName: file.name,
            fileType: file.name.endsWith(".ifc")
              ? "IFC"
              : file.type.startsWith("image/")
                ? "IMAGE"
                : "OTHER",
            fileSize: file.size,
            downloadUrl: `/api/files/v1/${projectId}/${encodeURIComponent(file.name)}`,
            createdAt: now(),
          },
          201,
        );
      }
      if (method === "GET" && parts.length === 5) {
        const key = `${parts[3]}/${parts[4]}`;
        const file = required(files.get(key));
        if (file instanceof Blob) return response(file);
        if (!file.url) return fail(404, "Bundled demo asset not found");
        const asset = await fetch(file.url);
        if (!asset.ok)
          return fail(asset.status, "Could not load bundled demo asset");
        const blob = await asset.blob();
        // Do not overwrite an upload or deletion that happened during the fetch.
        if (files.get(key) === file) files.set(key, blob);
        return response(blob);
      }
    }

    if (
      (path === "/api/stats/v1/platform" && method === "GET") ||
      (path === "/api/stats/v1/platform/refresh" && method === "POST")
    ) {
      return response({
        id: 1,
        projectCount: db.projects.length,
        userCount: db.users.length,
        fileCount: files.size,
        spaceOnDisk: [...files.values()].reduce(
          (sum, file) => sum + file.size,
          0,
        ),
        maxSpaceOnDisk: 1073741824,
        lastUpdate: now(),
      });
    }
    const telemetryPath = "/api/telemetry/v1";
    const completing = path === telemetryPath + "/complete";
    if (path === telemetryPath && method === "GET")
      return response(db.telemetry);
    if (method === "POST" && (path === telemetryPath || completing)) {
      if (!body.sessionId) return fail(400, "Telemetry session ID is required");
      const existing = db.telemetry.find((t) => t.sessionId === body.sessionId);
      // A delayed periodic ping must not overwrite the final selection.
      if (existing?.status === "VALIDATED" && !completing)
        return response(existing, 201);
      const record: TelemetryData = {
        ...body,
        id: existing?.id ?? Math.max(0, ...db.telemetry.map((t) => t.id)) + 1,
        status: completing ? "VALIDATED" : body.status,
      };
      if (existing) Object.assign(existing, record);
      else db.telemetry.push(record);
      return response(record, completing ? 200 : 201);
    }
    if (
      parts.slice(0, 3).join("/") === "api/telemetry/v1" &&
      method === "GET"
    ) {
      return response(
        parts[3] === "user"
          ? db.telemetry.filter((t) => t.userId === parts[4])
          : required(db.telemetry.find((t) => t.id === Number(parts[3]))),
      );
    }

    if (parts.slice(0, 3).join("/") === "api/recovery/v1") {
      if (parts.length === 3 && method === "GET")
        return response(page(db.recoveries));
      if (parts[3] === "request" && method === "POST") {
        const token = id();
        const recovery: PasswordRecoveryResponse = {
          email: body.email,
          token,
          resetLink: localLink(`/password?token=${token}`),
          expiryDate: expiry(),
          status: "PENDING",
        };
        db.recoveries.push(recovery);
        return response(recovery, 201);
      }
      if (["token", "validate"].includes(parts[3] ?? "") && method === "GET") {
        const recovery = db.recoveries.find(
          (r) => r.token === params.get("token"),
        );
        const valid =
          recovery?.status === "PENDING" &&
          Date.parse(recovery.expiryDate) > Date.now();
        return response(
          parts[3] === "validate"
            ? valid
            : { valid, recovery: recovery ?? null },
        );
      }
      if (parts[3] === "reset" && method === "POST") {
        const recovery = required(
          db.recoveries.find(
            (r) => r.token === body.token && r.status === "PENDING",
          ),
        );
        recovery.status = "USED";
        return response(recovery);
      }
      const recovery = required(
        db.recoveries.find((r) => r.token === parts[3]),
      );
      if (method === "DELETE") {
        db.recoveries = db.recoveries.filter((r) => r !== recovery);
        return response(null);
      }
      if (method === "PUT" && ["refresh", "revoke"].includes(parts[4] ?? "")) {
        recovery.status = parts[4] === "revoke" ? "REVOKED" : "PENDING";
        recovery.expiryDate = expiry();
        return response(recovery);
      }
    }
    return fail(501, `Demo endpoint not implemented: ${method} ${path}`);
  };
}

// Shared by auth and resource clients within this page; reload creates a fresh copy.
export const demoAdapter = createDemoAdapter();
