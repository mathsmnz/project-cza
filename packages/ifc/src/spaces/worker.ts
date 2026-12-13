import { IfcAPI } from 'web-ifc'
import wasmUrl from 'web-ifc/web-ifc.wasm?url'
import { analyzeFloor } from './analyze'
import type { SpaceRequest } from './client'
import { declarations } from './declared'
import { readGeometry, levelForStorey } from './read'

self.onmessage = async ({ data }: MessageEvent<SpaceRequest>) => {
  const api = new IfcAPI()
  try {
    await api.Init(() => wasmUrl, true)
    const model = api.OpenModel(new Uint8Array(data.bytes), {
      COORDINATE_TO_ORIGIN: true,
    })
    if (model < 0) throw Error('IFC inválido')
    const geometry = readGeometry(api, model, data.coordination)
    const declared = declarations(api, model)
    const { parts, openings, levels, storeys } = geometry
    const storey = storeys.find((s) => String(s.id) === data.storeyId)
    if (!storey && storeys.length) throw Error('Pavimento ausente no IFC')
    const ids = new Set(
      declared
        .filter((s) => String(s.storey) === data.storeyId)
        .map((s) => s.id),
    )
    let bottom = Infinity
    for (const p of parts)
      if (ids.has(p.id))
        for (const [, y] of p.points) bottom = Math.min(bottom, y)
    const y = data.floorY ?? (Number.isFinite(bottom) ? bottom : undefined)
    const level =
      y === undefined
        ? ids.size &&
          !levels.some((l) => l.doorStoreys?.length) &&
          storeys.length > 1
          ? undefined
          : levelForStorey(levels, data.storeyId, storeys.length > 1)
        : levels.find((l) => Math.abs(l.y - y) < 0.001)
    if (!level && data.floorY !== undefined && levels.length)
      throw Error('Piso sem laje correspondente')
    const result = analyzeFloor({
      ...data,
      declared,
      parts: level ? parts : parts.filter((p) => ids.has(p.id)),
      openings: level ? openings : [],
      level: level ?? { y: y ?? 0, slabs: [], doors: [] },
    })
    self.postMessage({ result })
  } catch (error) {
    self.postMessage({ error: String(error) })
  } finally {
    api.Dispose()
  }
}
