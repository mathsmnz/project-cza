import * as IFC from 'web-ifc'

export interface ElementQuantities {
  length?: number
  height?: number
  width?: number
  thickness?: number
  area?: number
}

type QuantityModel = {
  getAllPropertiesOfType(type: number): Promise<Record<string, any> | null | undefined>
}

function readNumericValue(quantity: Record<string, any> | undefined, field: string): number | undefined {
  const raw = Number(quantity?.[field]?.value ?? quantity?.[field])
  return Number.isFinite(raw) && raw > 0 ? raw : undefined
}

/**
 * Checks that a declared IFC quantity is reasonably compatible with the element's
 * observed geometric span before prioritizing it over a geometric estimate.
 */
export function isQuantityCompatible(declared: number | undefined, geometric: number): declared is number {
  if (declared === undefined || !Number.isFinite(declared) || declared <= 0.005) return false
  if (!Number.isFinite(geometric) || geometric <= 0.005) return true
  const ratio = declared / geometric
  return ratio >= 0.35 && ratio <= 2.6
}

/**
 * Indexes compatible IFC element quantities (IfcElementQuantity -> IfcQuantityLength / IfcQuantityArea)
 * attached via IfcRelDefinesByProperties.
 */
export async function indexElementQuantities(
  model: QuantityModel,
  lengthScale = 1,
): Promise<Map<number, ElementQuantities>> {
  const result = new Map<number, ElementQuantities>()
  const [rels, qsets, lengths, areas] = await Promise.all([
    model.getAllPropertiesOfType(IFC.IFCRELDEFINESBYPROPERTIES).catch(() => undefined),
    model.getAllPropertiesOfType(IFC.IFCELEMENTQUANTITY).catch(() => undefined),
    model.getAllPropertiesOfType(IFC.IFCQUANTITYLENGTH).catch(() => undefined),
    model.getAllPropertiesOfType(IFC.IFCQUANTITYAREA).catch(() => undefined),
  ])
  if (!rels || !qsets) return result

  const areaScale = lengthScale * lengthScale

  for (const rel of Object.values(rels)) {
    const qsetId = rel?.RelatingPropertyDefinition?.value
    const qset = typeof qsetId === 'number' ? qsets[qsetId] : undefined
    if (!qset || !Array.isArray(qset.Quantities)) continue
    const related = Array.isArray(rel?.RelatedObjects) ? rel.RelatedObjects : []
    if (!related.length) continue

    const parsed: ElementQuantities = {}
    for (const ref of qset.Quantities) {
      const qid = ref?.value
      if (typeof qid !== 'number') continue
      const lenQ = lengths?.[qid]
      if (lenQ) {
        const name = String(lenQ.Name?.value ?? '').toLowerCase()
        const raw = readNumericValue(lenQ, 'LengthValue')
        if (raw === undefined) continue
        const meters = raw * lengthScale
        if (name === 'length' || name === 'comprimento') parsed.length = meters
        else if (name === 'height' || name === 'altura') parsed.height = meters
        else if (name === 'width' || name === 'largura') parsed.width = meters
        else if (name === 'depth' || name === 'thickness' || name === 'espessura') parsed.thickness = meters
        continue
      }
      const areaQ = areas?.[qid]
      if (areaQ) {
        const name = String(areaQ.Name?.value ?? '').toLowerCase()
        const raw = readNumericValue(areaQ, 'AreaValue')
        if (raw === undefined) continue
        const m2 = raw * areaScale
        if (
          name === 'netarea' ||
          name === 'netsidearea' ||
          name === 'area' ||
          (parsed.area === undefined && (name === 'grossarea' || name === 'grosssidearea'))
        ) {
          parsed.area = m2
        }
      }
    }

    if (!Object.keys(parsed).length) continue
    for (const targetRef of related) {
      const id = targetRef?.value
      if (typeof id !== 'number') continue
      const existing = result.get(id) ?? {}
      result.set(id, { ...existing, ...parsed })
    }
  }

  return result
}
