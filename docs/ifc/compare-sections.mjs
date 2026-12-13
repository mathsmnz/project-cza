// Ensaio local. A alteração do algoritmo ocorre apenas no bundle em memória.
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { performance } from "node:perf_hooks";
import { resolve } from "node:path";
import { extract } from "../../packages/ifc/scripts/spaces/extract.mjs";

const requireIfc = createRequire(
  new URL("../../packages/ifc/package.json", import.meta.url),
);
const requireApp = createRequire(
  new URL("../../apps/sistema-cza/package.json", import.meta.url),
);
const { build } = await import(pathToFileURL(requireApp.resolve("vite")).href);
// Usar a mesma instância CommonJS de Three na qual Components instala o BVH.
const OBC = requireIfc("@thatopen/components");
const THREE = requireIfc("three");
const generator = new OBC.Components().get(OBC.SectionGenerator);
const entry = fileURLToPath(
  new URL("../../packages/ifc/src/spaces/analyze.ts", import.meta.url),
);
const bundle = await build({
  configFile: false,
  logLevel: "warn",
  plugins: [
    {
      name: "compare-section",
      enforce: "pre",
      transform(source, id) {
        if (!id.endsWith("/spaces/section.ts")) return;
        if (!source.includes("export function section("))
          throw Error("Rever entrada do ensaio");
        return (
          source.replace(
            "export function section(",
            "export function original(",
          ) +
          "\nexport let section = original; export function use(fn) { section = fn ?? original }"
        );
      },
      load(id) {
        if (id.replaceAll("\\", "/") === entry.replaceAll("\\", "/"))
          return (
            readFileSync(entry, "utf8") +
            "\nexport { use, original } from './section'"
          );
      },
    },
  ],
  build: { lib: { entry, formats: ["es"] }, write: false },
});
const chunk = (Array.isArray(bundle) ? bundle[0] : bundle).output.find(
  (c) => c.isEntry,
);
const { analyzeFloor, use, original } = await import(
  "data:text/javascript;base64," + Buffer.from(chunk.code).toString("base64")
);

// A entrada já está no espaço do visualizador. Uma chamada por peça preserva
// a origem IFC. O índice original do triângulo não é devolvido pela API.
function nativeSection(parts, y, epsilon = 1e-6) {
  generator.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y);
  const segments = [];
  for (const { id, geometryId, points, indices } of parts) {
    if (!indices.length) continue;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float64Array(points.flat()), 3),
    );
    geometry.setIndex(indices.slice());
    const mesh = new THREE.Mesh(geometry);
    const posAttr = new THREE.BufferAttribute(
      new Float64Array(indices.length * 3),
      3,
    );
    const { index } = generator.createEdges({ meshes: [mesh], posAttr });
    for (let i = 0; i < index; i += 2) {
      const a = [posAttr.getX(i), posAttr.getZ(i)];
      const b = [posAttr.getX(i + 1), posAttr.getZ(i + 1)];
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) > epsilon)
        segments.push({ id, geometryId, triangle: null, a, b });
    }
    geometry.disposeBoundsTree();
    geometry.dispose();
    mesh.material.dispose();
  }
  return segments;
}

const engines = [
  { name: "CZA", cut: original },
  { name: "OBC", cut: nativeSection },
];
let api;
if (process.argv[2]) {
  const { IfcAPI } = requireIfc(resolve(process.argv[2]));
  api = new IfcAPI();
  await api.Init();
  engines.push({
    name: "SectionMesh",
    cut(parts, y, epsilon = 1e-6) {
      const segments = [];
      for (const { id, geometryId, points, indices } of parts) {
        if (!indices.length) continue;
        const { lines } = api.SectionMesh(
          points.flat(),
          indices,
          { point: [0, y, 0], normal: [0, 1, 0] },
          { weld: epsilon, closeGap: 0 },
        );
        for (let i = 0; i < lines.length; i += 6) {
          const a = [lines[i], lines[i + 2]];
          const b = [lines[i + 3], lines[i + 5]];
          if (Math.hypot(a[0] - b[0], a[1] - b[1]) > epsilon)
            segments.push({ id, geometryId, triangle: null, a, b });
        }
      }
      return segments;
    },
  });
}
const dir = new URL(
  "../../packages/api/src/demo/assets/farroupilha/",
  import.meta.url,
);
const stats = engines.map(() => ({
  segments: 0,
  rooms: 0,
  same: 0,
  times: [],
}));
// Comparação independente por eixos de paredes. O detector retorna área de
// eixo, então aqui se compara somente o número de regiões por pavimento.
let lite;
const tolerances = [undefined, 0.01, 0.1, 0.15, 0.2];
const samples = tolerances.map(() => ({ rooms: 0, matches: 0 }));
if (process.argv[3]) {
  const lookup = createRequire(resolve(process.argv[3], "package.json"));
  const { IfcParser } = await import(
    pathToFileURL(lookup.resolve("@ifc-lite/parser")).href
  );
  const { extractWallSegmentsForStorey, detectEnclosedAreas } = await import(
    pathToFileURL(lookup.resolve("@ifc-lite/create")).href
  );
  lite = async (bytes, storey, expected) => {
    const store = await new IfcParser().parseColumnar(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    );
    const walls = extractWallSegmentsForStorey(store, storey);
    const counts = tolerances.map((snapTolerance, i) => {
      const options =
        snapTolerance === undefined ? undefined : { snapTolerance };
      const count = detectEnclosedAreas(walls.segments, options).length;
      samples[i].rooms += count;
      if (count === expected) samples[i].matches++;
      return count;
    });
    console.log(
      "IFC-Lite",
      storey,
      walls.segments.length,
      "/",
      walls.considered,
      counts,
    );
  };
}
const signature = (r) =>
  JSON.stringify([
    r.status,
    r.regions
      .map((room) => [
        room.area?.m2.toFixed(5),
        room.links.map((l) => l.doorId + "/" + l.kind).sort(),
      ])
      .sort(),
  ]);
let n = 0;
for (const model of readdirSync(dir)
  .filter((f) => f.endsWith(".ifc"))
  .sort()) {
  const data = await extract(readFileSync(new URL(model, dir)));
  const level = data.levels[0];
  const input = {
    ...data,
    level,
    model,
    storeyId: String(level.doorStoreys[0] ?? data.storeys[0].id),
  };
  const parts = data.parts.filter((p) =>
    ["wall", "column", "opening"].includes(p.kind),
  );
  const results = [];
  for (let j = 0; j < engines.length; j++) {
    const i = (n + j) % engines.length;
    const { cut } = engines[i];
    const start = performance.now();
    const count = cut(parts, level.y + 1.2).length;
    stats[i].times.push(performance.now() - start);
    use(cut);
    const r = analyzeFloor(input);
    stats[i].segments += count;
    stats[i].rooms += r.regions.length;
    results[i] = { count, rooms: r.regions.length, key: signature(r) };
  }
  n++;
  results.forEach((r, i) => {
    if (r.key === results[0].key) stats[i].same++;
  });
  console.log(
    model.slice(0, 8),
    results.map((r) => [r.count, r.rooms, r.key === results[0].key]),
  );
  if (lite)
    await lite(
      readFileSync(new URL(model, dir)),
      Number(input.storeyId),
      results[0].rooms,
    );
}
if (lite)
  console.table(
    samples.map((s, i) => ({ snap: tolerances[i] ?? "default", ...s })),
  );
for (const [i, s] of stats.entries()) {
  const median = s.times.sort((a, b) => a - b)[Math.floor(n / 2)];
  console.log(
    engines[i].name,
    s.segments,
    s.rooms,
    median.toFixed(2),
    "ms",
    s.same,
    "/",
    n,
  );
}
const coplanar = [
  {
    id: 1,
    geometryId: 1,
    points: [
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 1],
    ],
    indices: [0, 1, 2],
  },
];
console.log(
  "Aresta no plano",
  engines.map((e) => [e.name, e.cut(coplanar, 0).length]),
);
api?.Dispose();
