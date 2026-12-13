import { IfcAPI } from 'web-ifc'
import { readGeometry } from '../../src/spaces/read.ts'
import { declarations } from '../../src/spaces/declared.ts'
export async function extract(bytes, viewerMatrix) {
  const api = new IfcAPI()
  await api.Init()
  const model = api.OpenModel(bytes, { COORDINATE_TO_ORIGIN: true })
  try {
    if (model < 0) throw Error('IFC inválido')
    return {
      ...readGeometry(api, model, viewerMatrix),
      declared: declarations(api, model),
    }
  } finally {
    if (model >= 0) api.CloseModel(model)
    api.Dispose()
  }
}
