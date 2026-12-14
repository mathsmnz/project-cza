import { section } from '../../src/spaces/section.ts'
import { analyzeFloor } from '../../src/spaces/analyze.ts'
import { render } from './render.mjs'
export { analyzeFloor }
export { archiveKey, nameKey, parseArchive } from '../../src/spaces/archive.ts'
export { flatVolume } from '../../src/spaces/volume.ts'
export { surfaces, inside, headroom } from '../../src/spaces/interior.ts'

// This laboratory tests physical segmentation, independent of IfcSpace metadata.
export function diagnose(parts, level, height, epsilon, openings, repair = 0) {
  const result = render(
    section,
    parts,
    level,
    height,
    epsilon,
    openings,
    repair,
  )
  if (height === 0) return result
  const analysis = analyzeFloor({
    model: 'laboratório',
    storeyId: String(level.y),
    parts,
    level,
    height,
    epsilon,
    repair,
    openings,
    declared: [],
  })
  const arrows = []
  for (const region of result.regions) {
    if (region.external !== false) continue
    const room = analysis.regions.find((r) => r.name === region.name)
    if (!room) continue
    region.links = room.links.map((l) => ({
      doorId: l.doorId,
      destination:
        l.kind === 'external'
          ? 'Exterior'
          : (analysis.regions.find((r) => r.id === l.to)?.name ?? 'Incerto'),
    }))
    region.heightM = room.heightM
    region.volumeM3 = room.volumeM3
    const view = room.views[0]
    if (!view) continue
    region.view = view
    const [x, , z] = view.eye,
      [tx, , tz] = view.target
    const angle = (Math.atan2(tz - z, tx - x) * 180) / Math.PI
    const length = Math.hypot(tx - x, tz - z)
    arrows.push(`<g transform="translate(${x} ${z}) rotate(${angle})">
      <path d="M0 0 L${length} -.24 V.24 Z" fill="#244271" opacity=".13"/>
      <path d="M0 0 H${length}" stroke="#1c3653" stroke-width=".024" stroke-dasharray=".07 .04"/>
      <path d="M${length} 0 l-.15 -.065 v.13 Z" fill="#1c3653"/>
      <circle r=".09" fill="#1c3653" stroke="white" stroke-width=".025"/>
    </g>`)
  }
  result.warnings = [...new Set([...result.warnings, ...analysis.warnings])]
  result.svg = result.svg.replace(
    '</svg>',
    '<g class="views" pointer-events="none">' + arrows.join('') + '</g></svg>',
  )
  return result
}
