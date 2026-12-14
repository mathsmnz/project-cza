import { readFile } from "node:fs/promises";
import axios from "axios";
import { afterEach, expect, it, vi } from "vitest";
import seed from "../src/demo/seed.json";
import options from "../src/demo/farroupilha-options.json";
import measurements from "../src/demo/area-measurements.json";
import { createHash } from "node:crypto";
import { createDemoAdapter } from "../src/demo/adapter";
import { bundledAssets } from "../src/demo/assets";
import { downloadProjectFile, uploadProjectFile, listSpaceArchives } from "../src/files";

afterEach(() => vi.unstubAllGlobals());

it("lists only caches for active IFC versions in the selected project", async () => {
  const api = axios.create({ adapter: createDemoAdapter() });
  const before = await listSpaceArchives(api, "demo-house");
  expect(before).toHaveLength(17);
  await uploadProjectFile(api, new File(["changed"], "base.ifc"), "demo-house");
  expect(await listSpaceArchives(api, "demo-house")).toEqual(
    before.filter((key) => !key.startsWith("base.")),
  );
  await expect(listSpaceArchives(api, "other")).rejects.toMatchObject({
    response: { status: 404 },
  });
});

it('resolves every seeded tag and preserves hard constraints independently', async () => {
  const api = axios.create({ adapter: createDemoAdapter() });
  const tags = (await api.get('/api/tags/all/demo-house')).data;
  expect(tags).toHaveLength(16);
  const ids = new Set(tags.map(t => t.id));
  for (const item of [...seed.schemas[0].groups, ...seed.schemas[0].selections]) {
    expect(item.tags.length).toBeGreaterThan(0);
    expect(item.tags.every(id => ids.has(id))).toBe(true);
  }
  for (const selection of seed.schemas[0].selections) {
    expect(selection.constraints).toEqual(options.selections.find(s => s.id === selection.id).constraints);
  }
  expect(tags.every(t => t.category === 'FUNCTIONAL' && t.projectId === 'demo-house')).toBe(true);
  expect(seed.schemas[0].selections.find(s => s.label.startsWith('AFI01 -')).tags).not.toContain('farroupilha-garagem');
  expect(seed.schemas[0].selections.find(s => s.label.startsWith('AFIC02 -')).tags).toContain('farroupilha-servico');
  for (const session of seed.telemetry) {
    expect([...session.activeTags, ...session.abandonedTags].every(id => ids.has(id))).toBe(true);
  }
});

it("populates dashboard lists and keeps seeded recovery actions usable", async () => {
  const api = axios.create({ adapter: createDemoAdapter() });
  const stats = (await api.get("/api/stats/v1/platform")).data;
  expect(stats).toMatchObject({ userCount: 6, projectCount: 1, fileCount: 51 });
  expect(stats.spaceOnDisk).toBe(
    seed.files.reduce((sum, file) => sum + file.size, 0),
  );
  const invites = (await api.get("/api/users/v1/registration/invitations")).data
    .content;
  expect(invites).toHaveLength(5);
  expect(new URL(invites[0].registrationLink).searchParams.get("token")).toBe(
    invites[0].token,
  );
  const recoveries = (await api.get("/api/recovery/v1/")).data.content;
  expect(recoveries).toHaveLength(5);
  const pending = recoveries.find((r) => r.status === "PENDING");
  expect(
    (
      await api.get("/api/recovery/v1/validate", {
        params: { token: pending.token },
      })
    ).data,
  ).toBe(true);
  const sessions = (await api.get("/api/telemetry/v1")).data;
  expect(sessions).toHaveLength(12);
  expect(new Set(sessions.map((s) => s.status)).size).toBe(3);
  expect(sessions.every((s) => seed.users.some((u) => u.id === s.userId))).toBe(
    true,
  );
});

it("preserves all Farroupilha configurations and serves the exact supplied images and IFCs", async () => {
  const api = axios.create({ adapter: createDemoAdapter() });
  expect(seed.projects[0]?.name).toBe("Farroupilha");
  expect(seed.schemas[0]?.selections.map((s) => s.id)).toEqual(
    options.selections.map((s) => s.id),
  );
  expect(seed.schemas[0]?.groups.map((g) => g.id)).toEqual(
    options.data.map((g) => g.id),
  );
  const fetchAsset = vi.fn(async (url) => {
    const entry = seed.files.find((f) => bundledAssets[f.asset] === url);
    if (!entry) throw new Error(`Unexpected network request: ${url}`);
    const bytes = await readFile(
      new URL(
        `../src/demo/assets/farroupilha/${entry.asset}`,
        import.meta.url,
      ),
    );
    if (entry.fileName.endsWith(".png")) {
      expect([...bytes.subarray(0, 8)]).toEqual([
        137, 80, 78, 71, 13, 10, 26, 10,
      ]);
    } else if (entry.type === "application/json") {
      const archive = JSON.parse(bytes);
      const rooms = archive.floors.flatMap((floor) => floor.regions);
      expect(rooms.length).toBeGreaterThanOrEqual(4);
      expect(Object.keys(archive.names)).toHaveLength(rooms.length);
      for (const room of rooms) {
        const key = JSON.stringify([room.storeyId, room.id]);
        expect(archive.names[key]).toMatch(/^(Sala|Quarto|Banheiro|Garagem|Cômodo)/);
      }
      const selection = seed.schemas[0].selections.find(s => `${s.id}.ifc` === archive.model);
      const code = selection ? selection.label.split(" ")[0] : "BASE";
      expect(entry.asset).toBe(`spaces/${code}.json`);
      expect(archive.hash).toBe(measurements.models.find(m => m.code === code).sha256);
      expect(entry.fileName).toBe(`${selection?.id ?? "base"}.spaces-v1-${archive.hash}.json`);
    } else {
      expect(bytes.subarray(0, 13).toString()).toBe("ISO-10303-21;");
      const selection = seed.schemas[0].selections.find(s => `${s.id}.ifc` === entry.fileName);
      const code = selection ? selection.label.split(' - ')[0].trim() : 'BASE';
      const measured = measurements.models.find(m => m.code === code);
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(measured.sha256);
      expect(selection ? selection.area : seed.projects[0].baseArea).toBe(measured.groundSlabArea);
    }
    return new Response(Uint8Array.from(bytes), {
      headers: { "Content-Type": entry.type },
    });
  });
  vi.stubGlobal("fetch", fetchAsset);
  for (const file of seed.files) {
    const blob = await downloadProjectFile(api, file.projectId, file.fileName);
    expect(blob.type).toBe(file.type);
    expect(blob.size).toBe(file.size);
  }
  expect(seed.files).toHaveLength((options.selections.length + 1) * 3);
  expect(measurements.models.find(m => m.code === 'AFCC01').sha256)
    .not.toBe(measurements.models.find(m => m.code === 'AFCC02').sha256);
  expect(fetchAsset).toHaveBeenCalledTimes(seed.files.length);
  await downloadProjectFile(api, "demo-house", "base.png");
  expect(fetchAsset).toHaveBeenCalledTimes(seed.files.length);
  for (const selection of seed.schemas[0].selections) {
    expect(selection.hasImage).toBe(true);
    expect(selection.hasIfc).toBe(true);
    expect(seed.files.some((f) => f.fileName === `${selection.id}.ifc`)).toBe(
      true,
    );
    expect(selection.hasImage).toBe(
      seed.files.some((f) => f.fileName === `${selection.id}.png`),
    );
  }
  await uploadProjectFile(
    api,
    new File(["replacement"], "base.png", { type: "image/png" }),
    "demo-house",
  );
  expect(
    await (await downloadProjectFile(api, "demo-house", "base.png")).text(),
  ).toBe("replacement");
  const fresh = axios.create({ adapter: createDemoAdapter() });
  expect(
    (await downloadProjectFile(fresh, "demo-house", "base.png")).size,
  ).toBe(seed.files[0].size);
});
