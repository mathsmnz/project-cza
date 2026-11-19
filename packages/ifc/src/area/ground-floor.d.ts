export const FLOOR_LEVEL_TOLERANCE: number;
interface Point { x: number; y: number; z: number }
export function createGroundFloorAreaAccumulator(): {
  addTriangle(a: Point, b: Point, c: Point, visible?: boolean): void;
  result(): { value: number; elevation: number };
};
