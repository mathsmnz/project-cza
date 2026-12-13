import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { section } from '../../src/spaces/section.ts'
import { extract } from './extract.mjs'
import { render } from './render.mjs'

for (const [file, y, areas, exteriors] of [
  [
    'c89fa76ce653deb45c9f2c1c3ddc9561b50ef2d2426f4fae792c2e0151609029',
    0,
    [32.989, 7.797, 7.487, 4.843],
    2,
  ],
  [
    '7d0e869a646a7d6d83b8fc390ef62c394ebe01763e84982740b7f095bebd57c8',
    -1.5,
    [26.919, 24.622, 22.362, 7.797, 7.487, 4.843],
    4,
  ],
]) {
  test(
    'Farroupilha ' + file.slice(0, 8) + ' floor and inferred regions',
    async () => {
      const { parts, levels, openings } = await extract(
        readFileSync(
          new URL(
            '../../../api/src/demo/assets/farroupilha/' + file + '.ifc',
            import.meta.url,
          ),
        ),
      )
      assert.equal(levels[0].y, y)
      for (const height of [0.8, 1.2, 1.6]) {
        const { regions, warnings } = render(
          section,
          parts,
          levels[0],
          height,
          1e-6,
          openings,
        )
        assert.deepEqual(warnings, [], height + ' m')
        assert.deepEqual(
          regions
            .filter((r) => r.external === false)
            .map((r) => +r.m2.toFixed(3)),
          areas,
          height + ' m',
        )
        assert.equal(regions.filter((r) => r.external).length, exteriors)
      }
    },
  )
}

test('Farroupilha base: floor selection, units and raw sections', async () => {
  const bytes = readFileSync(
    new URL(
      '../../../api/src/demo/assets/farroupilha/base.ifc',
      import.meta.url,
    ),
  )
  const { parts, levels, counts, roofs, openings } = await extract(bytes)
  assert.equal(openings.length, 12)
  assert.equal(openings.filter((o) => o.element).length, 10)
  assert.deepEqual(counts, {
    wall: 16,
    column: 1,
    slab: 8,
    door: 5,
    window: 5,
    opening: 12,
  })
  assert.equal(roofs.length, 2)
  assert.equal(levels[0].y, 0)
  assert.deepEqual(levels[0].slabs, [92587, 92619, 183704, 183705])
  assert.equal(levels[0].doors.length, 5)
  for (const [height, expected] of [
    [0.8, 187],
    [1.2, 203],
    [1.6, 207],
    [4, 0],
  ]) {
    const { segments, svg, closures, uncertain, regions, errors, gaps } =
      render(section, parts, levels[0], height, 1e-6, openings)
    assert.equal(segments.length, expected)
    assert.doesNotMatch(svg, /NaN|Infinity/)
    assert.equal(svg.match(/Laje #/g)?.length, 4)
    assert.equal(errors, 0)
    assert.deepEqual(gaps, [])
    assert.deepEqual(uncertain, [])
    if (height === 4) {
      assert.equal(closures.length, 0)
      assert.ok(regions.every((r) => r.external))
      continue
    }
    assert.deepEqual(
      closures
        .filter((c) => c.duplicates.length)
        .map((c) => [c.element, ...c.duplicates]),
      [
        [45735, 184076],
        [87083, 184109],
      ],
    )
    assert.equal(closures.length, height === 0.8 ? 5 : height === 1.2 ? 9 : 10)
    assert.deepEqual(
      regions.filter((r) => r.external === false).map((r) => +r.m2.toFixed(3)),
      [16.328, 7.797, 7.487, 4.843],
    )
    assert.deepEqual(
      regions.filter((r) => r.external).map((r) => r.holes.length),
      [1, 0],
    )
  }
})
