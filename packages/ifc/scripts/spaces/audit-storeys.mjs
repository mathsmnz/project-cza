// node scripts/spaces/audit-storeys.mjs <file or directory> [...]
import { createHash } from 'node:crypto'
import {
  readFileSync,
  readdirSync,
  mkdirSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { basename, join } from 'node:path'
import { selectStorey } from '../../src/spaces/read.ts'
import { analysisUrl } from './bundle.mjs'
import { extract } from './extract.mjs'

const { analyzeFloor, inside } = await import(analysisUrl)
const out = new URL('../../dist/spaces/', import.meta.url)
mkdirSync(out, { recursive: true })
function* files(input) {
  if (!statSync(input).isDirectory()) {
    if (/\.ifc$/i.test(input)) yield input
    return
  }
  for (const entry of readdirSync(input, { withFileTypes: true })) {
    if (!entry.isSymbolicLink()) yield* files(join(input, entry.name))
  }
}
const models = new Map()
for (const root of process.argv.slice(2)) {
  for (const file of files(root)) {
    const bytes = readFileSync(file)
    const hash = createHash('sha256').update(bytes).digest('hex')
    if (models.has(hash)) {
      models.get(hash).files.push(file)
      continue
    }
    const entry = { hash, files: [file], floors: [] }
    models.set(hash, entry)
    const model = basename(file)
    try {
      const geometry = await extract(bytes)
      entry.declared = geometry.declared.length
      for (const { id, name, elevation } of geometry.storeys) {
        const floor = { id, name, elevation }
        entry.floors.push(floor)
        try {
          const input = selectStorey(geometry, geometry.declared, String(id))
          const { regions, status, warnings } = analyzeFloor({
            model,
            ...input,
          })
          for (const room of regions) {
            for (const { eye } of room.views)
              if (!room.footprints.some((f) => inside(f, [eye[0], eye[2]])))
                throw Error('Vista fora do ambiente ' + room.id)
            for (const link of room.links.filter(
              (l) => l.kind === 'internal',
            )) {
              const other = regions.find((r) => r.id === link.to)
              if (
                !other?.links.some(
                  (l) => l.doorId === link.doorId && l.to === room.id,
                )
              )
                throw Error('Ligação sem retorno ' + link.doorId)
            }
          }
          Object.assign(floor, {
            status,
            warnings,
            rooms: regions.length,
            views: regions.filter((r) => r.views.length).length,
            areas: regions.map((r) => r.area?.m2),
            sources: regions.map((r) => r.source),
            roomWarnings: regions.flatMap((r) => r.warnings),
          })
        } catch (error) {
          floor.error = String(error)
          process.exitCode = 1
        }
      }
      if (!entry.floors.some((f) => f.rooms))
        throw Error('Modelo sem ambientes')
    } catch (error) {
      entry.error = String(error)
      process.exitCode = 1
    }
    console.log(
      model.slice(0, 10),
      entry.floors
        .map((f) => f.error ?? [f.id, f.status, f.rooms, f.views].join(':'))
        .join(' '),
      entry.error ?? '',
    )
  }
}
if (!models.size) throw Error('Indique ao menos um arquivo ou diretório IFC')
writeFileSync(
  new URL('storeys.json', out),
  JSON.stringify([...models.values()], null, 2),
)
console.log(models.size + ' modelos distintos')
