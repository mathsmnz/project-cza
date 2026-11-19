// Shared by the viewer and the headless model audit. Coordinates are in metres.
export const FLOOR_LEVEL_TOLERANCE = 0.001;

export function createGroundFloorAreaAccumulator() {
  const surfaces = [];
  return {
    addTriangle(a, b, c, visible = true) {
      const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z;
      const vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const length = Math.hypot(nx, ny, nz);
      const min = Math.min(a.y, b.y, c.y), max = Math.max(a.y, b.y, c.y);
      if (!Number.isFinite(length) || length === 0 || ny / length < 0.99999 ||
        max - min > FLOOR_LEVEL_TOLERANCE) return;
      surfaces.push({ area: length / 2, height: (a.y + b.y + c.y) / 3, visible });
    },
    result() {
      if (!surfaces.length) throw new Error('Não foi possível medir a área: o modelo não possui superfícies horizontais de lajes FLOOR.');
      const elevation = surfaces.reduce((min, s) => Math.min(min, s.height), Infinity);
      const area = surfaces.reduce((sum, s) => sum + (
        s.visible && Math.abs(s.height - elevation) <= FLOOR_LEVEL_TOLERANCE ? s.area : 0
      ), 0);
      return { value: Math.round(area * 100) / 100, elevation };
    },
  };
}
