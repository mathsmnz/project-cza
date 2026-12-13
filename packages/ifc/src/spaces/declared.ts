import * as IFC from 'web-ifc'

export type DeclaredSpace = {
  id: number
  globalId?: string
  name?: string
  storey?: number
  external: boolean
  netArea?: number
  areaId?: number
  boundaries: { id: number; element?: number; kind?: string }[]
  warnings: string[]
}

type Ref = { value: number }

export function declarations(api: IFC.IfcAPI, model: number) {
  const ids = (type: number) => {
    const v = api.GetLineIDsWithType(model, type, true)
    return Array.from({ length: v.size() }, (_, i) => v.get(i))
  }
  const line = (id: number) => api.GetLine(model, id)
  const spaces = new Map<number, DeclaredSpace>()
  for (const id of ids(IFC.IFCSPACE)) {
    const row = line(id)
    spaces.set(id, {
      id,
      globalId: row.GlobalId?.value,
      name: row.LongName?.value?.trim() || row.Name?.value?.trim(),
      external:
        row.InteriorOrExteriorSpace?.value === 'EXTERNAL' ||
        row.PredefinedType?.value === 'EXTERNAL',
      boundaries: [],
      warnings: [],
    })
  }
  if (!spaces.size) return []
  const storeys = new Set(ids(IFC.IFCBUILDINGSTOREY))
  const parents = new Map<number, number>()
  for (const id of ids(IFC.IFCRELAGGREGATES)) {
    const r = line(id)
    for (const child of r.RelatedObjects ?? [])
      parents.set(child.value, r.RelatingObject.value)
  }
  for (const s of spaces.values()) {
    let parent = parents.get(s.id)
    const seen = new Set<number>()
    while (parent && !seen.has(parent)) {
      if (storeys.has(parent)) {
        s.storey = parent
        break
      }
      seen.add(parent)
      parent = parents.get(parent)
    }
    if (!s.storey) s.warnings.push('Pavimento não declarado')
  }
  for (const id of ids(IFC.IFCRELSPACEBOUNDARY)) {
    const r = line(id),
      s = spaces.get(r.RelatingSpace?.value)
    if (!s) continue
    const element = r.RelatedBuildingElement?.value
    const kind = element
      ? api.GetNameFromTypeCode(api.GetLineType(model, element))
      : undefined
    s.boundaries.push({ id, element, kind })
  }
  const project = ids(IFC.IFCPROJECT)[0]
  const assignment = project && line(project).UnitsInContext?.value
  const units: Ref[] = assignment ? line(assignment).Units : []
  const areaUnit = units
    .map((u) => line(u.value))
    .find((u) => u.UnitType?.value === 'AREAUNIT')
  for (const id of ids(IFC.IFCRELDEFINESBYPROPERTIES)) {
    const r = line(id)
    const refs: Ref[] = r.RelatedObjects ?? []
    const targets = refs
      .map((ref) => spaces.get(ref.value))
      .filter((s) => s !== undefined)
    if (!targets.length || !r.RelatingPropertyDefinition?.value) continue
    const set = line(r.RelatingPropertyDefinition.value)
    for (const ref of set.Quantities ?? []) {
      const q = line(ref.value)
      if (q.type !== IFC.IFCQUANTITYAREA || q.Name?.value !== 'NetFloorArea')
        continue
      const unit = q.Unit?.value ? line(q.Unit.value) : areaUnit
      const value = Number(q.AreaValue?.value)
      for (const space of targets) {
        if (
          unit?.Name?.value !== 'SQUARE_METRE' ||
          unit.Prefix ||
          !Number.isFinite(value) ||
          value <= 0
        ) {
          space.warnings.push('Área líquida sem unidade ou valor compatível')
        } else if (space.netArea !== undefined && space.netArea !== value) {
          space.warnings.push('Áreas líquidas conflitantes')
        } else {
          space.netArea = value
          space.areaId = ref.value
        }
      }
    }
  }
  return [...spaces.values()]
}
