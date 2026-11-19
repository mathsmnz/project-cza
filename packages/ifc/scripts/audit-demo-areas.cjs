// Read-only audit using the same web-ifc/Three.js geometry as the viewer.
// Run from any directory: node packages/ifc/scripts/audit-demo-areas.cjs
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const IFC = require('web-ifc');
const THREE = require('three');
const root = path.resolve(__dirname, '../../..');
const demo = path.join(root, 'packages/api/src/demo');
const output = path.resolve(root, '../output/farroupilha-audit');
const seed = JSON.parse(fs.readFileSync(path.join(demo, 'seed.json'), 'utf8'));
const round = n => Math.round(n * 100) / 100;

(async () => {
  const { createGroundFloorAreaAccumulator } = await import('../src/area/ground-floor.js');
  const api = new IFC.IfcAPI();
  await api.Init();
  const rows = [];
  const files = seed.files.filter(f => f.fileName.endsWith('.ifc'));
  const alternate = path.resolve(root, '../CASA_HIS_AFCC02(1).ifc');
  if (fs.existsSync(alternate)) files.push({fileName: 'AFCC02-alternate.ifc', source: alternate});
  for (const file of files) {
    const selection = seed.schemas[0].selections.find(s => `${s.id}.ifc` === file.fileName);
    const code = file.source ? 'AFCC02-alternate' : selection ? selection.label.split(' - ')[0].trim() : 'BASE';
    const bytes = fs.readFileSync(file.source || path.join(demo, 'assets/farroupilha', file.fileName));
    const model = api.OpenModel(new Uint8Array(bytes), { COORDINATE_TO_ORIGIN: true });
    if (model < 0) throw new Error(`Cannot open ${code}`);
    const slabs = [];
    const measurement = createGroundFloorAreaAccumulator();
    api.StreamAllMeshesWithTypes(model, [IFC.IFCSLAB], mesh => {
      const entity = api.GetLine(model, mesh.expressID);
      const levels = new Map();
      let appArea = 0;
      for (let g = 0; g < mesh.geometries.size(); g++) {
        const placed = mesh.geometries.get(g);
        const geometry = api.GetGeometry(model, placed.geometryExpressID);
        const vertices = api.GetVertexArray(geometry.GetVertexData(), geometry.GetVertexDataSize());
        const indices = api.GetIndexArray(geometry.GetIndexData(), geometry.GetIndexDataSize());
        // InstancedMesh matrices in the app are stored at Float32 precision.
        const matrix = new THREE.Matrix4().fromArray(new Float32Array(placed.flatTransformation));
        const p1 = new THREE.Vector3(), p2 = new THREE.Vector3(), p3 = new THREE.Vector3();
        const cb = new THREE.Vector3(), ab = new THREE.Vector3();
        const point = (p, i) => p.set(vertices[i * 6], vertices[i * 6 + 1], vertices[i * 6 + 2]).applyMatrix4(matrix);
        for (let i = 0; i < indices.length; i += 3) {
          point(p1, indices[i]); point(p2, indices[i + 1]); point(p3, indices[i + 2]);
          if (entity.PredefinedType?.value === 'FLOOR') measurement.addTriangle(p1, p2, p3);
          cb.subVectors(p3, p2); ab.subVectors(p1, p2); cb.cross(ab);
          const area = cb.length() / 2;
          if (area === 0 || cb.clone().normalize().y <= 0.9) continue;
          const height = Math.round((p1.y + p2.y + p3.y) / 3 * 1000) / 1000;
          levels.set(height, (levels.get(height) || 0) + area);
          if (p1.y < 0.1) appArea += area;
        }
        geometry.delete();
      }
      slabs.push({ id: mesh.expressID, name: entity.Name?.value, predefinedType: entity.PredefinedType?.value,
        appArea, upwardSurfaces: [...levels].map(([height, area]) => ({height, area})) });
    });
    const appArea = round(slabs.reduce((sum,s) => sum + s.appArea, 0));
    const { elevation: groundHeight, value: groundSlabArea } = measurement.result();
    const row = { code, storedArea: file.source ? null : selection?.area ?? seed.projects[0].baseArea, appSlabArea: appArea,
      groundHeight, groundSlabArea,
      sha256: crypto.createHash('sha256').update(bytes).digest('hex'), slabs };
    rows.push(row);
    console.log(`${code}: stored=${row.storedArea}; strict cutoff=${appArea}; ground slabs=${groundSlabArea}; height=${groundHeight}`);
    api.CloseModel(model);
  }
  fs.mkdirSync(output, {recursive:true});
  fs.writeFileSync(path.join(output, 'model-areas.json'), JSON.stringify(rows,null,2)+'\n');
  const report = ['# Farroupilha area audit', '',
    'Read-only audit of bundled IFCs using web-ifc 0.0.66 and Three.js. Values are m².',
    'Ground slab area sums upward-facing IFCSLAB surfaces typed FLOOR on the lowest floor plane (1 mm tolerance). It is a model-derived slab surface sum, not a certified usable/gross area or a polygon union. Overlapping slabs would count twice.',
    'Ground slab area uses the shared viewer calculation. Strict cutoff reproduces the former algorithm for comparison only. The audit is read-only.', '',
    '| Configuration | Stored area | Ground slab area | Strict cutoff |',
    '|---|---:|---:|---:|',
    ...rows.map(r => `| ${r.code} | ${r.storedArea ?? 'n/a'} | ${r.groundSlabArea} | ${r.appSlabArea} |`), '',
    'AFCC02 uses the distinct CASA_HIS_AFCC02(1).ifc source. Hashes and per-slab details are recorded in model-areas.json.'];
  fs.writeFileSync(path.join(output, 'area-comparison.md'), report.join('\n')+'\n');
})().catch(error => { console.error(error); process.exitCode = 1; });
