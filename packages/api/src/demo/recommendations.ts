import type {
  ProjectResponse,
  Selection,
  TagResponse,
  TagCategory,
} from "../types";
import type {
  BlockingReason,
  RecommendationRequest,
  RecommendationResponse,
  RecommendationConfigResponse,
  RankedSelection,
  IneligibleSelection,
} from "../recommendations";

// Mirrors RecommendationService.evaluateCatalog and ProjectRecommendationConfig.
export function defaultConfig(projectId: string): RecommendationConfigResponse {
  return {
    projectId,
    rankingVersion: "cbr-jaccard-v1",
    aestheticWeight: 0.45,
    functionalWeight: 0.45,
    interventionPenalty: 0.1,
    interventionAcceptanceBonus: 0.1,
  };
}

function constraints(
  s: Selection,
  r: RecommendationRequest,
  cost: number,
  delta: number,
  area: number,
) {
  const reasons: BlockingReason[] = [];
  const c = s.constraints;
  function requireIf(
    blocked: boolean | undefined,
    code: string,
    message: string,
  ) {
    if (blocked) reasons.push({ type: "MANDATORY", code, message });
  }
  requireIf(
    c?.requiresSpaceFront && r.spaceFront === false,
    "SPACE_FRONT_REQUIRED",
    "Requer espaço livre frontal no terreno.",
  );
  requireIf(
    c?.requiresSpaceSide && r.spaceSide === false,
    "SPACE_SIDE_REQUIRED",
    "Requer espaço livre lateral no terreno.",
  );
  requireIf(
    c?.requiresSpaceBack && r.spaceBack === false,
    "SPACE_BACK_REQUIRED",
    "Requer espaço livre nos fundos do terreno.",
  );
  requireIf(
    c?.requiresVehicle && r.hasVehicle === false,
    "VEHICLE_REQUIRED",
    "Opção destinada a moradores com veículo.",
  );
  requireIf(
    r.residentsCount != null && (c?.minResidentsCount ?? 0) > r.residentsCount,
    "MIN_RESIDENTS_REQUIRED",
    `Exige no mínimo ${c?.minResidentsCount} moradores.`,
  );
  function limit(
    value: number,
    max: number | null | undefined,
    code: string,
    label: string,
  ) {
    if (max != null && value > max)
      reasons.push({
        type: "ADJUSTABLE",
        code,
        message: `${label} (${value.toFixed(2)}) excede o limite de ${max.toFixed(2)}.`,
      });
  }
  limit(cost, r.maxTotalCost, "MAX_TOTAL_COST_EXCEEDED", "Custo total em R$");
  limit(delta, r.maxDeltaCost, "MAX_DELTA_COST_EXCEEDED", "Acréscimo em R$");
  limit(area, r.maxTotalArea, "MAX_TOTAL_AREA_EXCEEDED", "Área total em m²");
  return reasons;
}

function jaccard(a: string[], b: string[]) {
  const union = new Set([...a, ...b]);
  return union.size ? a.filter((id) => b.includes(id)).length / union.size : 0;
}
const round = (value: number) =>
  (Math.sign(value) * Math.round(Math.abs(value) * 10000)) / 10000;

export function evaluate(
  project: ProjectResponse,
  selections: Selection[],
  tags: TagResponse[],
  cfg: RecommendationConfigResponse,
  r: RecommendationRequest,
): RecommendationResponse {
  const lookup = new Map<string, TagResponse>();
  for (const t of tags)
    if (t.projectId == null || t.projectId === project.id) {
      lookup.set(t.id, t);
      lookup.set(t.name, t);
    }
  const normalize = (ids: string[] = []) => [
    ...new Set(
      ids.filter((id) => id?.trim()).map((id) => lookup.get(id)?.id ?? id),
    ),
  ];
  const label = (id: string) => lookup.get(id)?.name ?? id;
  const aesthetic = normalize(r.preferredAestheticTagIds);
  const functional = normalize(r.preferredFunctionalTagIds);
  const accepted = normalize(r.acceptedInterventionTagIds);
  const aw = aesthetic.length ? Math.max(0, cfg.aestheticWeight) : 0;
  const fw = functional.length ? Math.max(0, cfg.functionalWeight) : 0;
  const rankedEligible: RankedSelection[] = [];
  const ineligible: IneligibleSelection[] = [];
  const hints = new Set<string>();
  for (const s of selections) {
    const base = project.baseCost ?? 0;
    const totalCost = s.cost ?? base;
    const deltaCost = Number((totalCost - base).toFixed(2));
    const totalArea = s.area ?? project.baseArea ?? 0;
    const item = {
      selectionId: s.id,
      label: s.label,
      relatedGroups: s.relatedGroups ?? [],
      relatedCombos: s.relatedCombos ?? [],
      totalCost,
      deltaCost,
      totalArea,
    };
    const blockingReasons = constraints(s, r, totalCost, deltaCost, totalArea);
    if (blockingReasons.length) {
      ineligible.push({ ...item, blockingReasons });
      for (const reason of blockingReasons)
        if (reason.type === "ADJUSTABLE")
          hints.add(
            reason.code === "MAX_TOTAL_AREA_EXCEEDED"
              ? "Aumente o limite de área máxima."
              : "Aumente o limite de orçamento ou acréscimo.",
          );
      continue;
    }
    const ids = normalize(s.tags ?? []);
    const byCategory = (category: TagCategory) =>
      ids.filter((id) => lookup.get(id)?.category === category);
    const a = byCategory("AESTHETIC"),
      f = byCategory("FUNCTIONAL"),
      i = byCategory("CONSTRAINT");
    const aj = jaccard(aesthetic, a),
      fj = jaccard(functional, f);
    const semantic = aw + fw ? (aw * aj + fw * fj) / (aw + fw) : 0;
    const unwantedInterventionTags = i
      .filter((id) => !accepted.includes(id))
      .map(label);
    const acceptedInterventionTags = i
      .filter((id) => accepted.includes(id))
      .map(label);
    const penalty = i.length
      ? cfg.interventionPenalty * (unwantedInterventionTags.length / i.length)
      : 0;
    const bonus = cfg.interventionAcceptanceBonus * jaccard(accepted, i);
    const matchedAestheticTags = aesthetic
      .filter((id) => a.includes(id))
      .map(label);
    const matchedFunctionalTags = functional
      .filter((id) => f.includes(id))
      .map(label);
    const score = {
      aestheticJaccard: round(aj),
      functionalJaccard: round(fj),
      semanticScore: round(semantic),
      interventionPenalty: round(penalty),
      interventionAcceptanceBonus: round(bonus),
      finalScore: round(semantic - penalty + bonus),
      matchedAestheticTags,
      matchedFunctionalTags,
      acceptedInterventionTags,
      unwantedInterventionTags,
    };
    const notes: string[] = [];
    if (!functional.length && !aesthetic.length)
      notes.push("Ordem neutra por custo e elegibilidade");
    if (matchedFunctionalTags.length)
      notes.push("Funcional: " + matchedFunctionalTags.join(", "));
    if (matchedAestheticTags.length)
      notes.push("Estético: " + matchedAestheticTags.join(", "));
    if (!notes.length) notes.push("Compatível com as restrições obrigatórias");
    if (unwantedInterventionTags.length)
      notes.push(
        "Intervenções adicionais não solicitadas: " +
          unwantedInterventionTags.join(", "),
      );
    if (acceptedInterventionTags.length)
      notes.push(
        "Intervenções aceitas: " + acceptedInterventionTags.join(", "),
      );
    rankedEligible.push({
      ...item,
      score,
      description: s.description ?? "",
      tags: s.tags ?? [],
      hasImage: s.hasImage ?? true,
      hasIfc: s.hasIfc ?? true,
      rank: 0,
      explanation: notes.join(" • "),
    });
  }
  const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  rankedEligible.sort(
    (a, b) =>
      b.score.finalScore - a.score.finalScore ||
      a.totalCost - b.totalCost ||
      compare(a.label, b.label) ||
      compare(a.selectionId, b.selectionId),
  );
  rankedEligible.forEach((item, index) => (item.rank = index + 1));
  const noSolution = !rankedEligible.length;
  if (!hints.size)
    hints.add(
      selections.length
        ? "Revise os dados do terreno e do perfil."
        : "Cadastre alternativas para este projeto.",
    );
  return {
    projectId: project.id,
    rankingVersion: cfg.rankingVersion,
    appliedConfig: cfg,
    totalEvaluated: selections.length,
    eligibleCount: rankedEligible.length,
    ineligibleCount: ineligible.length,
    noSolution,
    recoveryHints: noSolution ? [...hints] : [],
    recommended: rankedEligible.slice(0, 3),
    rankedEligible,
    ineligible,
  };
}
