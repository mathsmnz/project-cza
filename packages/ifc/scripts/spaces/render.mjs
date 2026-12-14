import {
  reconstruct,
  wallSections,
  resolveOpenings,
  regions,
} from '../../src/spaces/planar.ts'

export function render(
  section,
  parts,
  level,
  height,
  epsilon,
  openings = [],
  repair = 0,
) {
  const walls = parts.filter((p) => p.kind === 'wall' || p.kind === 'column')
  const floor = parts.filter((p) => level.slabs.includes(p.id))
  const xs = [],
    zs = []
  for (const part of [...walls, ...floor])
    for (const [x, , z] of part.points) {
      xs.push(x)
      zs.push(z)
    }
  const left = Math.min(...xs) - 0.5,
    top = Math.min(...zs) - 0.5
  const width = Math.max(...xs) - left + 0.5,
    depth = Math.max(...zs) - top + 0.5
  const triangles = []
  const plan = floor
    .map(({ id, points, indices }) => {
      let path = ''
      for (let i = 0; i < indices.length; i += 3) {
        const triangle = indices.slice(i, i + 3).map((j) => points[j])
        if (triangle.every((p) => Math.abs(p[1] - level.y) < 0.001)) {
          triangles.push(triangle.map(([x, , z]) => [x, z]))
          path +=
            'M' + triangle.map(([x, , z]) => [x, z].join(',')).join('L') + 'Z'
        }
      }
      return '<path d="' + path + '"><title>Laje #' + id + '</title></path>'
    })
    .join('')
  const segments = section(walls, level.y + height, epsilon)
  const topology = wallSections(segments, epsilon, repair)
  const cuts = section(
    parts.filter((p) => p.kind === 'opening'),
    level.y + height,
    epsilon,
  )
  const voids = reconstruct(cuts, epsilon, 0)
  const mapping = resolveOpenings(
    openings,
    topology.contours,
    voids.contours,
    epsilon,
  )
  const result = regions(
    triangles,
    topology.contours,
    mapping.closures,
    epsilon,
  )
  const warnings = []
  if (result.errors)
    warnings.push(result.errors + ' falhas na formação dos polígonos')
  if (topology.gaps.length)
    warnings.push(topology.gaps.length + ' extremos abertos')
  if (mapping.uncertain.length)
    warnings.push('Vãos incertos #' + mapping.uncertain.join(', #'))
  if (!level.doors.length) warnings.push('Laje sem soleira confirmada')
  if (!segments.length) warnings.push('Sem paredes ou pilares no corte')
  if (!triangles.length) warnings.push('Sem piso horizontal')
  const polygon = (ring) => 'M' + ring.join('L') + 'Z'
  const solids = topology.contours
    .map(
      ({ id, rings }) =>
        '<path d="' +
        rings.map(polygon).join('') +
        '"><title>#' +
        id +
        '</title></path>',
    )
    .join('')
  const bridges = topology.repairs
    .map(
      ({ id, a, b }) =>
        '<path d="M' +
        a +
        'L' +
        b +
        '"><title>Reparo #' +
        id +
        '</title></path>',
    )
    .join('')
  const gaps = topology.gaps
    .map(
      ({ point: [x, z] }) =>
        '<circle cx="' + x + '" cy="' + z + '" r=".045" />',
    )
    .join('')
  const strips = mapping.closures
    .map(
      ({ id, host, kind, element, ring, duplicates }) =>
        '<path fill="' +
        (kind === 'door' ? '#ef9233' : '#0085af') +
        '" d="' +
        polygon(ring) +
        '"><title>' +
        (kind === 'door' ? 'Porta' : 'Janela') +
        ' #' +
        element +
        ' · parede #' +
        host +
        ' · vão #' +
        [id, ...duplicates].join(' / #') +
        '</title></path>',
    )
    .join('')
  let internal = 0,
    external = 0
  const colors = [
    '#a9dec5',
    '#c7c8f7',
    '#f8d593',
    '#f5b8ac',
    '#a6d9ec',
    '#dfc7e6',
  ]
  const areas = result.regions
    .map((r, i) => {
      r.name =
        r.external === null
          ? 'Incerto ' + (i + 1)
          : r.external
            ? 'Exterior ' + ++external
            : 'Ambiente ' + String(++internal).padStart(2, '0')
      r.color =
        r.external === false
          ? colors[(internal - 1) % colors.length]
          : '#e4eaee'
      r.warnings = r.m2 < 0.25 ? ['Área pequena · revisar'] : []
      const path = [r.outer, ...r.holes].map(polygon).join('')
      return (
        '<path data-index="' +
        i +
        '" d="' +
        path +
        '" fill="' +
        r.color +
        '"><title>' +
        r.name +
        ' · ≈ ' +
        r.m2.toFixed(3) +
        ' m²</title></path>'
      )
    })
    .join('')
  const lines = segments
    .map(
      ({ id, geometryId, triangle, a, b }) =>
        '<path d="M' +
        a +
        'L' +
        b +
        '"><title>#' +
        id +
        ' · geometria ' +
        geometryId +
        ' · triângulo ' +
        triangle +
        '</title></path>',
    )
    .join('')
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="850" height="' +
    (850 * depth) / width +
    '" viewBox="' +
    [left, top, width, depth].join(' ') +
    '">' +
    '<rect x="' +
    left +
    '" y="' +
    top +
    '" width="' +
    width +
    '" height="' +
    depth +
    '" fill="#fff"/>' +
    '<g class="floor" fill="#dce9ee" stroke="#dce9ee" stroke-width=".002">' +
    plan +
    '</g>' +
    '<g class="areas" fill-rule="evenodd" stroke="#879ba6" stroke-width=".009">' +
    areas +
    '</g>' +
    '<g class="solids" fill-rule="evenodd" fill="#203648">' +
    solids +
    '</g>' +
    '<g class="strips">' +
    strips +
    '</g>' +
    '<g class="cut" fill="none" stroke="#075953" stroke-linecap="round" stroke-width=".018">' +
    lines +
    '</g><g class="repairs" stroke="#de2950" fill="#de2950" stroke-width=".025">' +
    bridges +
    gaps +
    '</g></svg>'
  return { svg, segments, ...topology, ...mapping, ...result, warnings }
}
