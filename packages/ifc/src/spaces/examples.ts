import { spaceVersion, type SpaceRegion, type SpaceResult } from './contract'

function example(
  regions: SpaceRegion[],
  status: SpaceResult['status'],
): SpaceResult {
  return {
    version: spaceVersion,
    model: 'exemplo-L',
    storeyId: '0',
    status,
    regions,
    warnings: [],
  }
}
const l: SpaceRegion = {
  id: 'L',
  storeyId: '0',
  source: 'inferred',
  name: 'Ambiente em L',
  floorY: 0,
  footprints: [
    {
      outer: [
        [0, 0],
        [5, 0],
        [5, 2],
        [2, 2],
        [2, 4],
        [0, 4],
      ],
      holes: [],
    },
  ],
  area: { m2: 14, source: 'estimated' },
  elements: { walls: [], doors: [], windows: [] },
  links: [],
  views: [{ kind: 'interior', eye: [1, 1.55, 3], target: [1, 1.55, 1] }],
  warnings: [],
}
export const concave = example([l], 'success')
export const column = example(
  [
    {
      ...l,
      id: 'column',
      name: 'Ambiente com pilar',
      footprints: [
        {
          outer: [
            [0, 0],
            [5, 0],
            [5, 4],
            [0, 4],
          ],
          holes: [
            [
              [2, 1.5],
              [3, 1.5],
              [3, 2.5],
              [2, 2.5],
            ],
          ],
        },
      ],
      area: { m2: 19, source: 'estimated' },
      views: [{ kind: 'interior', eye: [1, 1.55, 1], target: [4, 1.55, 1] }],
    },
  ],
  'success',
)
export const empty = example([], 'empty')
export const partial = example(
  [
    { ...l, views: [], warnings: ['Sem posição interna segura'] },
    {
      ...l,
      id: 'ifc:42',
      name: 'Espaço declarado',
      source: 'ifc',
      footprints: [],
      area: undefined,
      views: [],
      warnings: ['IfcSpace sem contorno utilizável'],
    },
  ],
  'partial',
)
