export type ArmRuleCategory = 'finalSelection' | 'abandonedSelections'

export type ArmRule = {
  category: ArmRuleCategory
  antecedents: string[]
  consequents: string[]
  support: number
  confidence: number
  lift: number
  interpretation: string
}

export const armDatasetSummary = {
  loadedSessions: 81,
  validatedSessions: 16,
  filteredSessions: 9,
  filterDescription: "status='VALIDATED' e sessões a partir de 2026-07-11 15:00:00 -03",
  finalSelectionTransactions: 9,
  abandonedSelectionTransactions: 6,
}

export const armRules: ArmRule[] = [
  {
    category: 'finalSelection',
    antecedents: ['AFG'],
    consequents: ['AFPI'],
    support: 0.444444,
    confidence: 1,
    lift: 2.25,
    interpretation:
      'Quando a garagem frontal aparece nas escolhas finais, a ampliação frontal/posterior integrada também aparece neste recorte.',
  },
  {
    category: 'finalSelection',
    antecedents: ['AFPI'],
    consequents: ['AFG'],
    support: 0.444444,
    confidence: 1,
    lift: 2.25,
    interpretation: 'AFPI e AFG formam um par forte de coocorrência nas escolhas validadas.',
  },
  {
    category: 'finalSelection',
    antecedents: ['AF', 'AP'],
    consequents: ['AFPI'],
    support: 0.444444,
    confidence: 1,
    lift: 2.25,
    interpretation:
      'A combinação de ampliação frontal e posterior converge para a alternativa integrada AFPI.',
  },
  {
    category: 'finalSelection',
    antecedents: ['AF', 'AP'],
    consequents: ['AFG'],
    support: 0.444444,
    confidence: 1,
    lift: 2.25,
    interpretation:
      'Sessões com AF e AP tendem a incluir também garagem frontal no conjunto final.',
  },
  {
    category: 'finalSelection',
    antecedents: ['AP'],
    consequents: ['AFPI'],
    support: 0.444444,
    confidence: 0.8,
    lift: 1.8,
    interpretation:
      'AP aparece frequentemente associado a soluções integradas, mas não de forma exclusiva.',
  },
  {
    category: 'finalSelection',
    antecedents: ['AFG'],
    consequents: ['AF'],
    support: 0.444444,
    confidence: 1,
    lift: 1.5,
    interpretation:
      'A garagem frontal quase sempre pressupõe ampliação frontal no conjunto selecionado.',
  },
  {
    category: 'finalSelection',
    antecedents: ['AFCC01'],
    consequents: ['ALC01'],
    support: 0.111111,
    confidence: 1,
    lift: 9,
    interpretation:
      'Regra rara, mas muito forte: quando AFCC01 aparece neste recorte, ALC01 também aparece.',
  },
  {
    category: 'finalSelection',
    antecedents: ['ALC01'],
    consequents: ['AFCC01'],
    support: 0.111111,
    confidence: 1,
    lift: 9,
    interpretation:
      'ALC01 e AFCC01 aparecem como associação específica de baixa frequência e alto lift.',
  },
  {
    category: 'finalSelection',
    antecedents: ['ALP01'],
    consequents: ['AFCC01'],
    support: 0.111111,
    confidence: 0.5,
    lift: 4.5,
    interpretation:
      'ALP01 tem associação relevante com AFCC01, mas depende de outros itens no carrinho final.',
  },
  {
    category: 'abandonedSelections',
    antecedents: ['ALC01'],
    consequents: ['AFCC01'],
    support: 0.333333,
    confidence: 1,
    lift: 3,
    interpretation:
      'ALC01 e AFCC01 também aparecem juntos como rejeição, sugerindo possível fricção nessa família de alternativas.',
  },
  {
    category: 'abandonedSelections',
    antecedents: ['AFCC01'],
    consequents: ['ALP01'],
    support: 0.333333,
    confidence: 1,
    lift: 3,
    interpretation:
      'Quando AFCC01 é abandonada, ALP01 também tende a aparecer entre rejeições no recorte analisado.',
  },
  {
    category: 'abandonedSelections',
    antecedents: ['AF', 'ALC01'],
    consequents: ['AFCC01'],
    support: 0.333333,
    confidence: 1,
    lift: 3,
    interpretation:
      'A família AF + ALC01 + AFCC01 aparece como padrão de abandono, possivelmente indicando excesso de complexidade.',
  },
  {
    category: 'abandonedSelections',
    antecedents: ['AFCC02'],
    consequents: ['ALP02'],
    support: 0.166667,
    confidence: 1,
    lift: 6,
    interpretation: 'AFCC02 e ALP02 formam uma rejeição rara, mas altamente associada.',
  },
  {
    category: 'abandonedSelections',
    antecedents: ['AFCC02', 'AFG'],
    consequents: ['ALP02'],
    support: 0.166667,
    confidence: 1,
    lift: 6,
    interpretation:
      'Quando AFCC02 e AFG são abandonadas juntas, ALP02 também aparece abandonada neste recorte.',
  },
  {
    category: 'abandonedSelections',
    antecedents: ['AFG'],
    consequents: ['AFCC02'],
    support: 0.166667,
    confidence: 0.5,
    lift: 3,
    interpretation:
      'Parte dos abandonos envolvendo AFG também envolve AFCC02, sinalizando um cluster de rejeição ligado à garagem.',
  },
]
