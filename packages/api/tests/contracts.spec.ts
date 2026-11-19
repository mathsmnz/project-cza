import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AxiosError,
  AxiosHeaders,
  type InternalAxiosRequestConfig,
} from "axios";
import {
  createApiClient,
  createHttpClient,
  isPublicEndpoint,
} from "../src/client";
import { apiLogin, apiRefresh, apiLogout } from "../src/auth";
import {
  validateRecoveryToken,
  fetchRecoveryToken,
  resetPassword,
} from "../src/recovery";
import { updateUser, deleteUser } from "../src/users";
import {
  createProject,
  updateProject,
  deleteProject,
  fetchUserProjects,
} from "../src/projects";
import {
  uploadProjectFile,
  downloadProjectFile,
  getProjectFileUrl,
} from "../src/files";
import {
  setProjectSelections,
  fetchProjectSelections,
} from "../src/selections";
import { getInvitationByToken, completeRegistration } from "../src/invitations";
import { getSetupStatus, executeSetup } from "../src/setup";
import { createTag, fetchAllTagsForProject } from "../src/tags";
import { createTelemetry } from "../src/telemetry";
import { fetchPlatformStats } from "../src/stats";
import type { CreateTelemetryRequest } from "../src/types";

function recordingClient(data: unknown = {}) {
  const api = createHttpClient("https://backend.example/");
  const requests: InternalAxiosRequestConfig[] = [];
  api.defaults.adapter = async (config) => {
    requests.push(config);
    return { config, data, status: 200, statusText: "OK", headers: {} };
  };
  return { api, requests };
}

describe("backend contracts shared by all apps", () => {
  it("uses the recovery v1 route and bare boolean, preserving nullable token details", async () => {
    const { api, requests } = recordingClient(false);
    expect(await validateRecoveryToken(api, "a&b")).toBe(false);
    expect(requests[0]).toMatchObject({
      url: "/api/recovery/v1/validate",
      params: { token: "a&b" },
    });
    const token = recordingClient({ valid: false, recovery: null });
    expect(await fetchRecoveryToken(token.api, "expired")).toEqual({
      valid: false,
      recovery: null,
    });
    await resetPassword(api, { token: "abc", password: "new password" });
    expect(JSON.parse(requests[1]!.data)).toEqual({
      token: "abc",
      password: "new password",
    });
  });

  it("uses the same login and refresh envelope, and cookie transport", async () => {
    const response = {
      accessToken: "jwt",
      user: {
        id: "u",
        username: "u",
        email: "u@test.com",
        name: "U",
        lastname: "Last",
      },
    };
    const { api, requests } = recordingClient(response);
    expect(
      await apiLogin(api, { email: "u@test.com", password: "secret" }),
    ).toEqual(response);
    expect(await apiRefresh(api)).toEqual(response);
    await apiLogout(api);
    expect(requests.map((r) => r.url)).toEqual([
      "/api/auth/v1/login",
      "/api/auth/v1/refresh",
      "/api/auth/v1/logout",
    ]);
    for (const request of requests) {
      expect(request.withCredentials).toBe(true);
      expect(request.headers.get("X-Requested-With")).toBe("XMLHttpRequest");
    }
  });

  it("maps user roles to userType and returns the backend update response", async () => {
    const user = {
      id: "u/1",
      username: "user",
      name: "User",
      lastName: "Last",
      email: "u@test.com",
      role: "ADMIN" as const,
    };
    const { api, requests } = recordingClient(user);
    expect(await updateUser(api, user)).toEqual(user);
    expect(requests[0]!.url).toBe("/api/users/v1/u%2F1");
    expect(JSON.parse(requests[0]!.data)).toEqual({
      username: "user",
      name: "User",
      lastName: "Last",
      email: "u@test.com",
      userType: "ADMIN",
    });
    await deleteUser(api, "u/1", "verification");
    expect(JSON.parse(requests[1]!.data)).toEqual({
      verificationCode: "verification",
    });
  });

  it("keeps project writes and plain-text deletion aligned with the controller", async () => {
    const { api, requests } = recordingClient();
    const request = {
      name: "Project",
      description: "Description",
      userIds: ["u"],
    };
    await createProject(api, request);
    await updateProject(api, "p/1", request);
    await deleteProject(api, "p/1", "confirmation");
    await fetchUserProjects(api, "u/1");
    expect(requests.map((r) => r.url)).toEqual([
      "/api/projects/v1/",
      "/api/projects/v1/p%2F1",
      "/api/projects/v1/p%2F1/delete",
      "/api/users/v1/u%2F1/projects",
    ]);
    expect(JSON.parse(requests[0]!.data)).toEqual(request);
    expect(requests[2]!.data).toBe("confirmation");
    expect(requests[2]!.headers.getContentType()).toBe("text/plain");
  });

  it("uploads multipart fields and downloads binary data with encoded path segments", async () => {
    const { api, requests } = recordingClient(new Blob(["file"]));
    const file = new File(["content"], "plan.ifc");
    await uploadProjectFile(api, file, "project", "user");
    expect(requests[0]!.data).toBeInstanceOf(FormData);
    expect(requests[0]!.data.get("file").name).toBe("plan.ifc");
    expect(requests[0]!.data.get("projectId")).toBe("project");
    expect(requests[0]!.data.get("userId")).toBe("user");
    expect(await downloadProjectFile(api, "p/1", "a #.ifc")).toBeInstanceOf(
      Blob,
    );
    expect(requests[1]).toMatchObject({
      url: "/api/files/v1/p%2F1/a%20%23.ifc",
      responseType: "blob",
    });
    expect(getProjectFileUrl(api, "p", "file.ifc")).toBe(
      "https://backend.example/api/files/v1/p/file.ifc",
    );
  });

  it("uses one customization object and maps only 404 to absent selections", async () => {
    const schema = { id: null, label: "Schema", groups: [], selections: [] };
    const { api, requests } = recordingClient(schema);
    expect(await setProjectSelections(api, "p", schema)).toEqual(schema);
    expect(JSON.parse(requests[0]!.data)).toEqual(schema);
    for (const status of [404, 403]) {
      const error = new AxiosError("failed", undefined, undefined, undefined, {
        status,
      } as never);
      api.defaults.adapter = async () => {
        throw error;
      };
      if (status === 404)
        expect(await fetchProjectSelections(api, "p")).toBeNull();
      else await expect(fetchProjectSelections(api, "p")).rejects.toBe(error);
    }
  });

  it("uses invitation queries, encoded registration tokens, setup headers, tags and telemetry contracts", async () => {
    const { api, requests } = recordingClient();
    await getInvitationByToken(api, "a&b");
    await completeRegistration(api, "a/b", {
      name: "U",
      lastName: "L",
      username: "user",
      password: "secret",
    });
    await getSetupStatus(api);
    await executeSetup(
      api,
      { name: "U", username: "user", email: "u@test.com", password: "secret" },
      " setup-secret ",
    );
    await createTag(api, {
      name: "Tag",
      category: "FUNCTIONAL",
      scope: "GLOBAL",
    });
    await fetchAllTagsForProject(api, "p/1");
    const telemetry: CreateTelemetryRequest = {
      userId: "u",
      sessionId: "s",
      status: "VALIDATED",
      sessionStart: "2026-11-09T00:00:00Z",
      groupSelections: {},
      comboSelections: {},
      formSubmissions: 1,
      finalSelection: [],
      abandonedSelections: [],
      activeTags: [],
      abandonedTags: [],
      activeConstraints: [],
      abandonedConstraints: [],
      problemSpace: {},
      formResets: 0,
      elapsedTime: 100,
    };
    await createTelemetry(api, telemetry);
    await fetchPlatformStats(api);
    expect(requests.map((r) => r.url)).toEqual([
      "/api/users/v1/registration/invitations/invite",
      "/api/users/v1/registration/a%2Fb",
      "/api/users/v1/management/setup/status",
      "/api/users/v1/management/seed",
      "/api/tags",
      "/api/tags/all/p%2F1",
      "/api/telemetry/v1",
      "/api/stats/v1/platform",
    ]);
    expect(requests[0]!.params).toEqual({ token: "a&b" });
    expect(requests[3]!.headers.get("X-Setup-Secret")).toBe("setup-secret");
    expect(JSON.parse(requests[6]!.data)).toEqual(telemetry);
  });
});

describe("shared authentication transport", () => {
  const disposers: Array<() => void> = [];
  afterEach(() => {
    disposers.splice(0).forEach((dispose) => dispose());
    vi.restoreAllMocks();
  });

  it("matches backend public paths and methods without substring exemptions", () => {
    expect(isPublicEndpoint("/api/users/v1/registration/token", "post")).toBe(
      true,
    );
    expect(isPublicEndpoint("/api/users/v1/registration/token", "get")).toBe(
      false,
    );
    expect(
      isPublicEndpoint("/api/users/v1/registration/invitations", "post"),
    ).toBe(false);
    expect(
      isPublicEndpoint("/api/users/v1/registration/invitations/invite", "post"),
    ).toBe(false);
    expect(
      isPublicEndpoint("/api/projects/v1/private?next=/api/auth/v1/login"),
    ).toBe(false);
    expect(isPublicEndpoint("/api/auth/v1/login/extra")).toBe(false);
    expect(isPublicEndpoint("/api/recovery/v1/request")).toBe(false);
  });

  function client() {
    const auth = {
      accessToken: "old" as string | null,
      user: null,
      setAccessToken(token: string | null) {
        this.accessToken = token;
      },
      setUser() {},
      refresh: vi.fn(async () => {
        auth.accessToken = "new";
        return "new";
      }),
      logout: vi.fn(async () => {}),
    };
    const result = createApiClient(undefined, () => auth);
    disposers.push(result.dispose);
    return { ...result, auth };
  }

  it("coalesces concurrent 401s and retries each request once with the new token", async () => {
    const { api, auth } = client();
    const attempts: string[] = [];
    api.defaults.adapter = async (config) => {
      attempts.push(String(config.headers.Authorization));
      if (config.headers.Authorization === "Bearer old")
        throw new AxiosError("expired", "401", config, undefined, {
          status: 401,
          data: {},
          statusText: "",
          headers: {},
          config,
        });
      return { status: 200, statusText: "OK", config, headers: {}, data: "ok" };
    };
    const results = await Promise.all([
      api.get("/api/projects/v1/"),
      api.get("/api/users/v1/"),
    ]);
    expect(results.map((r) => r.data)).toEqual(["ok", "ok"]);
    expect(auth.refresh).toHaveBeenCalledTimes(1);
    expect(attempts).toEqual([
      "Bearer old",
      "Bearer old",
      "Bearer new",
      "Bearer new",
    ]);
  });

  it("rejects public 401s without refreshing and strips inherited authorization", async () => {
    const { api, auth } = client();
    api.defaults.headers.common.Authorization = "Bearer stale";
    api.defaults.adapter = async (config) => {
      expect(config.headers.get("Authorization")).toBeUndefined();
      throw new AxiosError("invalid", "401", config, undefined, {
        status: 401,
        data: {},
        statusText: "",
        headers: new AxiosHeaders(),
        config,
      });
    };
    await expect(api.post("/api/auth/v1/login")).rejects.toThrow("invalid");
    expect(auth.refresh).not.toHaveBeenCalled();
  });

  it("rejects all waiting requests on refresh failure without a retry loop", async () => {
    const { api, auth } = client();
    auth.refresh.mockRejectedValue(new Error("refresh expired"));
    api.defaults.adapter = async (config) => {
      throw new AxiosError("expired", "401", config, undefined, {
        status: 401,
        data: {},
        statusText: "",
        headers: {},
        config,
      });
    };
    const results = await Promise.allSettled([
      api.get("/api/projects/v1/"),
      api.get("/api/users/v1/"),
    ]);
    expect(results.every((r) => r.status === "rejected")).toBe(true);
    expect(auth.refresh).toHaveBeenCalledTimes(1);
    expect(auth.logout).toHaveBeenCalledTimes(1);
  });
});
