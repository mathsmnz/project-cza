import {
  evaluateProjectRecommendations,
  fetchRecommendationConfig,
  updateRecommendationConfig,
} from "../src/recommendations";
import {
  createCustomerDesign,
  updateCustomerDesign,
  fetchCustomerDesigns,
  deleteCustomerDesign,
} from "../src/designs";
import {
  completeTelemetry,
  createTelemetry,
  getAllTelemetry,
} from "../src/telemetry";
import type { CreateTelemetryRequest } from "../src/types";
import axios from "axios";
import seed from "../src/demo/seed.json";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createDemoAdapter } from "../src/demo/adapter";
import {
  createProject,
  fetchProjects,
  updateProjectBaseModel,
  deleteProject,
} from "../src/projects";
import {
  fetchProjectSelections,
  setProjectSelections,
} from "../src/selections";
import { uploadProjectFile, downloadProjectFile } from "../src/files";
import {
  inviteUser,
  completeRegistration,
  revokeInvitation,
} from "../src/invitations";
import { updateUser } from "../src/users";

const client = () => axios.create({ adapter: createDemoAdapter() });
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("in-memory demo backend", () => {
  it("ranks the offline catalog and explains mandatory and adjustable exclusions", async () => {
    const api = client();
    vi.stubGlobal(
      "fetch",
      vi.fn(() => {
        throw Error("unexpected network");
      }),
    );
    const pid = seed.projects[0]!.id;
    const result = await evaluateProjectRecommendations(api, pid, {
      preferredFunctionalTagIds: ["farroupilha-garagem"],
    });
    expect(result.totalEvaluated).toBe(16);
    expect(result.recommended).toEqual(result.rankedEligible.slice(0, 3));
    expect(result.recommended[0]?.score.matchedFunctionalTags).toContain(
      "Garagem",
    );
    const blocked = await evaluateProjectRecommendations(api, pid, {
      spaceSide: false,
      maxTotalCost: 1,
    });
    expect(blocked.noSolution).toBe(true);
    expect(blocked.ineligibleCount).toBe(16);
    expect(blocked.recoveryHints.length).toBeGreaterThan(0);
    expect(
      blocked.ineligible.flatMap((i) => i.blockingReasons.map((r) => r.code)),
    ).toEqual(
      expect.arrayContaining([
        "SPACE_SIDE_REQUIRED",
        "MAX_TOTAL_COST_EXCEEDED",
      ]),
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it("applies local configuration only to the current demo", async () => {
    const api = client();
    const pid = seed.projects[0]!.id;
    const cfg = await fetchRecommendationConfig(api, pid);
    await updateRecommendationConfig(api, pid, { ...cfg, functionalWeight: 0 });
    const result = await evaluateProjectRecommendations(api, pid, {
      preferredFunctionalTagIds: ["farroupilha-garagem"],
    });
    expect(result.appliedConfig.functionalWeight).toBe(0);
    expect(
      result.rankedEligible.every((s) => s.score.semanticScore === 0),
    ).toBe(true);
    expect(await fetchRecommendationConfig(client(), pid)).toEqual(cfg);
  });

  it("keeps designs local and supports conflicts, overwrite and deletion", async () => {
    const api = client();
    const pid = seed.projects[0]!.id;
    const input = {
      name: "Casa",
      selectedGroups: ["C"],
      selectedCombos: ["ALC01"],
      profileData: { spaceSide: true },
    };
    const first = await createCustomerDesign(api, pid, input);
    const update = { ...input, name: "Casa 2", expectedVersion: first.version };
    const next = await updateCustomerDesign(api, pid, first.id, update);
    expect(next.version).toBe(first.version + 1);
    expect(await fetchCustomerDesigns(api, pid)).toEqual([next]);
    expect(await fetchCustomerDesigns(client(), pid)).toEqual([]);
    await expect(
      updateCustomerDesign(api, pid, first.id, update),
    ).rejects.toMatchObject({
      response: {
        status: 409,
        data: { code: "DESIGN_VERSION_CONFLICT", onlineDesign: next },
      },
    });
    const forced = await updateCustomerDesign(api, pid, first.id, {
      ...update,
      forceOverwrite: true,
    });
    expect(forced.version).toBe(next.version + 1);
    await deleteCustomerDesign(api, pid, first.id);
    expect(await fetchCustomerDesigns(api, pid)).toEqual([]);
  });

  it("persists project and editor saves until a fresh page database is created", async () => {
    const api = client();
    const project = await createProject(api, {
      name: "New house",
      description: "Demo",
      userIds: ["demo-admin"],
    });
    await updateProjectBaseModel(api, project.id, { baseArea: 90 });
    await setProjectSelections(api, project.id, {
      id: null,
      label: "Edited",
      groups: [],
      selections: [],
    });
    expect(
      (await fetchProjects(api)).content.find((p) => p.id === project.id)
        ?.baseArea,
    ).toBe(90);
    const schema = await fetchProjectSelections(api, project.id);
    expect(schema?.label).toBe("Edited");
    schema!.label = "Unsaved mutation";
    expect((await fetchProjectSelections(api, project.id))?.label).toBe(
      "Edited",
    );
    expect(
      (await fetchProjects(client())).content.some((p) => p.id === project.id),
    ).toBe(false);
    await deleteProject(api, project.id, "DEMO");
    expect((await fetchProjects(api)).totalElements).toBe(1);
  });

  it("round-trips binary uploads without network or persistence", async () => {
    const api = client();
    const file = new File([new Uint8Array([0, 255, 42])], "uploaded.ifc", {
      type: "application/octet-stream",
    });
    await uploadProjectFile(api, file, "demo-house");
    expect(
      new Uint8Array(
        await (
          await downloadProjectFile(api, "demo-house", "uploaded.ifc")
        ).arrayBuffer(),
      ),
    ).toEqual(new Uint8Array([0, 255, 42]));
    await expect(
      client().get("/api/files/v1/demo-house/uploaded.ifc"),
    ).rejects.toMatchObject({ response: { status: 404 } });
  });

  it("supports dashboard invitations, users, pagination and local recovery", async () => {
    const api = client();
    const invitation = await inviteUser(api, {
      email: "new@example.com",
      role: "EDITOR",
      projectIds: ["demo-house"],
    });
    const token = new URL(invitation.registrationLink).searchParams.get(
      "token",
    )!;
    const user = await completeRegistration(api, token, {
      username: "new",
      name: "New",
      lastName: "User",
      password: "demo",
    });
    expect(
      (await api.get(`/api/users/v1/${user.id}/projects`)).data,
    ).toHaveLength(1);
    expect((await updateUser(api, { ...user, role: "ADMIN" })).role).toBe(
      "ADMIN",
    );
    expect(
      (await api.get("/api/users/v1/", { params: { size: 1, page: 1 } })).data,
    ).toMatchObject({ totalElements: 7, numberOfElements: 1, number: 1 });
    await revokeInvitation(api, token);
    expect(
      (
        await api.get("/api/users/v1/registration/invitations/invite", {
          params: { token },
        })
      ).data.status,
    ).toBe("REVOKED");
    const recovery = (
      await api.post("/api/recovery/v1/request", { email: user.email })
    ).data;
    await api.post("/api/recovery/v1/reset", {
      token: recovery.token,
      password: "new",
    });
    expect(
      (
        await api.get("/api/recovery/v1/validate", {
          params: { token: recovery.token },
        })
      ).data,
    ).toBe(false);
  });

  it("completes telemetry offline and keeps one validated record across retries and late pings", async () => {
    const api = client();
    const ping: CreateTelemetryRequest = {
      userId: "demo-admin",
      sessionId: "offline-session",
      status: "CUSTOMIZING",
      sessionStart: new Date().toISOString(),
      groupSelections: {},
      comboSelections: {},
      finalSelection: [],
      abandonedSelections: [],
      activeTags: [],
      abandonedTags: [],
      activeConstraints: [],
      abandonedConstraints: [],
      problemSpace: { isDemoOrTest: "true" },
      formSubmissions: 0,
      formResets: 0,
      elapsedTime: 10,
    };
    const first = await createTelemetry(api, ping);
    const done = { ...ping, finalSelection: ["ALC01"], formSubmissions: 1 };
    const saved = await completeTelemetry(api, done);
    expect(saved).toMatchObject({ ...done, id: first.id, status: "VALIDATED" });
    expect(await completeTelemetry(api, done)).toEqual(saved);
    expect(await createTelemetry(api, ping)).toEqual(saved);
    const sessions = await getAllTelemetry(api);
    expect(sessions.filter((t) => t.sessionId === ping.sessionId)).toHaveLength(
      1,
    );
    expect(await completeTelemetry(client(), done)).toMatchObject({
      sessionId: ping.sessionId,
      status: "VALIDATED",
    });
  });

  it("keeps tags, telemetry and statistics in memory and rejects unknown routes", async () => {
    const api = client();
    const tag = (
      await api.post("/api/tags", {
        name: "Local",
        category: "FUNCTIONAL",
        scope: "PROJECT_SPECIFIC",
        projectId: "demo-house",
      })
    ).data;
    expect((await api.get("/api/tags/all/demo-house")).data).toHaveLength(
      seed.tags.length + 1,
    );
    await api.delete(`/api/tags/${tag.id}`);
    expect((await api.get("/api/tags/all/demo-house")).data).toHaveLength(
      seed.tags.length,
    );
    await api.post("/api/telemetry/v1", {
      userId: "demo-admin",
      sessionId: "session",
    });
    expect(
      (await api.get("/api/telemetry/v1/user/demo-admin")).data,
    ).toHaveLength(1);
    expect((await api.get("/api/stats/v1/platform")).data).toMatchObject({
      projectCount: 1,
      userCount: 6,
    });
    await expect(
      api.get("https://real-backend.invalid/not-supported"),
    ).rejects.toMatchObject({ response: { status: 501 } });
  });

  it("uses the same demo database for auth and resource clients without cross-tab state", async () => {
    vi.stubEnv("VITE_DEMO_MODE", "true");
    const storage = {
      getItem: vi.fn(() => {
        throw new Error("Storage accessed");
      }),
      setItem: vi.fn(),
    };
    const channel = vi.fn(() => {
      throw new Error("Broadcast accessed");
    });
    vi.stubGlobal("localStorage", storage);
    vi.stubGlobal("BroadcastChannel", channel);
    const { createApiClient, createHttpClient } = await import("../src/client");
    const authApi = createHttpClient("https://real-backend.invalid");
    const auth = {
      accessToken: null,
      user: null,
      setAccessToken: vi.fn(),
      setUser: vi.fn(),
      logout: vi.fn(),
      refresh: async () =>
        (await authApi.post("/api/auth/v1/refresh")).data.accessToken,
    };
    const resource = createApiClient(
      "https://real-backend.invalid",
      () => auth,
    );
    expect(await resource.synchronizedTokenRefresh()).toContain(".demo");
    await resource.api.post("/api/auth/v1/logout");
    await expect(authApi.post("/api/auth/v1/refresh")).rejects.toMatchObject({
      response: { status: 401 },
    });
    expect(storage.getItem).not.toHaveBeenCalled();
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(channel).not.toHaveBeenCalled();
  });

  it("keeps the normal HTTP adapter when demo mode is disabled", async () => {
    vi.stubEnv("VITE_DEMO_MODE", "false");
    const { createHttpClient } = await import("../src/client");
    expect(
      createHttpClient("https://backend.invalid").defaults.adapter,
    ).toEqual(axios.defaults.adapter);
  });
});
