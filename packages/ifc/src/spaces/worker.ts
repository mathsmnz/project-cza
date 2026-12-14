import { IfcAPI } from 'web-ifc'
import wasmUrl from 'web-ifc/web-ifc.wasm?url'
import { analyzeFloor } from './analyze'
import type { SpaceRequest } from './client'
import { declarations } from './declared'
import { readGeometry, selectStorey } from './read'
import { readFixtures } from './fixtures'
import { suggestNames } from './naming'

self.onmessage = async ({
  data,
}: MessageEvent<SpaceRequest & { storeyIds?: string[] }>) => {
  const api = new IfcAPI()
  try {
    await api.Init(() => wasmUrl, true)
    const model = api.OpenModel(new Uint8Array(data.bytes), {
      COORDINATE_TO_ORIGIN: true,
    })
    if (model < 0) throw Error('IFC inválido')
    const geometry = readGeometry(api, model, data.coordination)
    const declared = declarations(api, model)
    const fixtures = data.references
      ? readFixtures(api, model, data.coordination)
      : undefined
    const analyze = (storeyId: string) => {
      const floor = analyzeFloor({
        ...data,
        ...selectStorey(geometry, declared, storeyId, data.floorY),
      })
      return data.references && fixtures
        ? suggestNames(floor, fixtures, data.references)
        : floor
    }
    self.postMessage(
      data.storeyIds
        ? { results: data.storeyIds.map(analyze) }
        : { result: analyze(data.storeyId) },
    )
  } catch (error) {
    self.postMessage({ error: String(error) })
  } finally {
    api.Dispose()
  }
}
