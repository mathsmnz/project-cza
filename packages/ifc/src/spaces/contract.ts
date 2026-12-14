export type XYZ = [number, number, number]
export type XZ = [number, number]
export type Footprint = { outer: XZ[]; holes: XZ[][] }

export const spaceVersion = 1
export interface SpaceRegion {
  id: string
  storeyId: string
  name?: string
  suggestion?: { name: string; source: 'objects' | 'similar'; matches?: number }
  source: 'ifc' | 'inferred' | 'manual'
  floorY: number
  footprints: Footprint[]
  area?: { m2: number; source: 'ifc' | 'estimated' }
  heightM?: number
  volumeM3?: number
  elements: { walls: number[]; doors: number[]; windows: number[] }
  links: {
    doorId: number
    to?: string
    kind: 'internal' | 'external' | 'unknown'
  }[]
  views: {
    kind: 'interior' | 'isometric' | 'elevation'
    eye: XYZ
    target: XYZ
  }[]
  warnings: string[]
}
export interface SpaceResult {
  version: typeof spaceVersion
  model: string
  storeyId: string
  status: 'success' | 'partial' | 'empty'
  regions: SpaceRegion[]
  warnings: string[]
}
