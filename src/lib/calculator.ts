import type { PackagingCategory, PlasticEntry, PolymerType } from './circulariq';

export interface EmissionFactor {
  virginKgCo2ePerKg: number;
  recycledKgCo2ePerKg: number;
  recyclabilityNote: string;
}

/**
 * Screening-level cradle-to-gate polymer emission factors (kg CO2e per kg resin).
 * Indicative industry averages for planning and comparison; replace with verified
 * supplier EPD values for formal ESG disclosures.
 */
export const POLYMER_FACTORS: Record<PolymerType, EmissionFactor> = {
  PET: {
    virginKgCo2ePerKg: 3.4,
    recycledKgCo2ePerKg: 1.4,
    recyclabilityNote: 'Widely collected; strong regional rPET demand.',
  },
  HDPE: {
    virginKgCo2ePerKg: 2.5,
    recycledKgCo2ePerKg: 1.1,
    recyclabilityNote: 'High mechanical recyclability for rigid containers.',
  },
  LDPE: {
    virginKgCo2ePerKg: 2.9,
    recycledKgCo2ePerKg: 1.3,
    recyclabilityNote: 'Clean industrial film recycles well; dirty film harder.',
  },
  PP: {
    virginKgCo2ePerKg: 2.6,
    recycledKgCo2ePerKg: 1.2,
    recyclabilityNote: 'Good value for returnable crates, caps, and tubs.',
  },
  PS: {
    virginKgCo2ePerKg: 3.7,
    recycledKgCo2ePerKg: 1.9,
    recyclabilityNote: 'Limited local recycling infrastructure.',
  },
  PVC: {
    virginKgCo2ePerKg: 2.4,
    recycledKgCo2ePerKg: 1.2,
    recyclabilityNote: 'Avoid in single-use packaging; contaminates PET streams.',
  },
  'Multi-layer': {
    virginKgCo2ePerKg: 4.1,
    recycledKgCo2ePerKg: 2.8,
    recyclabilityNote: 'Very low recyclability; prime candidate for redesign.',
  },
  Other: {
    virginKgCo2ePerKg: 3.1,
    recycledKgCo2ePerKg: 1.6,
    recyclabilityNote: 'Confirm exact resin code with packaging supplier.',
  },
};

export interface CalculatorLineItem {
  id: string;
  label: string;
  material: PolymerType;
  category: PackagingCategory;
  unitsPerMonth: number;
  gramsPerUnit: number;
  recycledPct: number;
}

export interface ItemPreset {
  id: string;
  label: string;
  material: PolymerType;
  category: PackagingCategory;
  gramsPerUnit: number;
  defaultRecycledPct: number;
  defaultUnits: number;
}

export const PACKAGING_PRESETS: ItemPreset[] = [
  {
    id: 'pet-500ml',
    label: '500ml PET bottle (incl. cap & label)',
    material: 'PET',
    category: 'Bottles & Jars',
    gramsPerUnit: 19,
    defaultRecycledPct: 25,
    defaultUnits: 120000,
  },
  {
    id: 'pet-1l',
    label: '1L PET beverage bottle',
    material: 'PET',
    category: 'Bottles & Jars',
    gramsPerUnit: 32,
    defaultRecycledPct: 20,
    defaultUnits: 60000,
  },
  {
    id: 'hdpe-1l-jug',
    label: '1L HDPE detergent / dairy jug',
    material: 'HDPE',
    category: 'Rigid Containers',
    gramsPerUnit: 48,
    defaultRecycledPct: 30,
    defaultUnits: 25000,
  },
  {
    id: 'ldpe-shrink',
    label: 'Shrink wrap pack (per case)',
    material: 'LDPE',
    category: 'Films & Wraps',
    gramsPerUnit: 38,
    defaultRecycledPct: 10,
    defaultUnits: 18000,
  },
  {
    id: 'ldpe-stretch',
    label: 'Pallet stretch wrap (per pallet)',
    material: 'LDPE',
    category: 'Films & Wraps',
    gramsPerUnit: 240,
    defaultRecycledPct: 0,
    defaultUnits: 900,
  },
  {
    id: 'multi-sachet',
    label: 'Single-serve multi-layer sachet',
    material: 'Multi-layer',
    category: 'Sachets & Pouches',
    gramsPerUnit: 4.5,
    defaultRecycledPct: 0,
    defaultUnits: 180000,
  },
  {
    id: 'pp-tub',
    label: '500g PP food container / tub',
    material: 'PP',
    category: 'Rigid Containers',
    gramsPerUnit: 24,
    defaultRecycledPct: 15,
    defaultUnits: 35000,
  },
  {
    id: 'pp-crate',
    label: 'Replacement PP distribution crate',
    material: 'PP',
    category: 'Crates & Pallets',
    gramsPerUnit: 1400,
    defaultRecycledPct: 50,
    defaultUnits: 150,
  },
];

export interface ScenarioTemplate {
  id: string;
  name: string;
  summary: string;
  items: Array<Omit<CalculatorLineItem, 'id'>>;
}

export const SCENARIO_TEMPLATES: ScenarioTemplate[] = [
  {
    id: 'beverage',
    name: 'Beverage bottler',
    summary: '500ml & 1L PET lines with case shrink wrap',
    items: [
      {
        label: '500ml PET bottle (incl. cap & label)',
        material: 'PET',
        category: 'Bottles & Jars',
        unitsPerMonth: 180000,
        gramsPerUnit: 19,
        recycledPct: 25,
      },
      {
        label: '1L PET beverage bottle',
        material: 'PET',
        category: 'Bottles & Jars',
        unitsPerMonth: 65000,
        gramsPerUnit: 32,
        recycledPct: 20,
      },
      {
        label: 'Shrink wrap pack (per case)',
        material: 'LDPE',
        category: 'Films & Wraps',
        unitsPerMonth: 22000,
        gramsPerUnit: 38,
        recycledPct: 10,
      },
      {
        label: 'Pallet stretch wrap (per pallet)',
        material: 'LDPE',
        category: 'Films & Wraps',
        unitsPerMonth: 750,
        gramsPerUnit: 240,
        recycledPct: 0,
      },
    ],
  },
  {
    id: 'fmcg',
    name: 'FMCG & food packs',
    summary: 'Sachets, rigid tubs, and HDPE household jugs',
    items: [
      {
        label: 'Single-serve multi-layer sachet',
        material: 'Multi-layer',
        category: 'Sachets & Pouches',
        unitsPerMonth: 260000,
        gramsPerUnit: 4.5,
        recycledPct: 0,
      },
      {
        label: '500g PP food container / tub',
        material: 'PP',
        category: 'Rigid Containers',
        unitsPerMonth: 45000,
        gramsPerUnit: 24,
        recycledPct: 15,
      },
      {
        label: '1L HDPE detergent / dairy jug',
        material: 'HDPE',
        category: 'Rigid Containers',
        unitsPerMonth: 28000,
        gramsPerUnit: 48,
        recycledPct: 30,
      },
    ],
  },
  {
    id: 'retail',
    name: 'Retail & logistics',
    summary: 'Secondary wrap, HDPE packs, and returnable crates',
    items: [
      {
        label: 'Pallet stretch wrap (per pallet)',
        material: 'LDPE',
        category: 'Films & Wraps',
        unitsPerMonth: 1800,
        gramsPerUnit: 240,
        recycledPct: 10,
      },
      {
        label: 'Carry bags / transit poly mailers',
        material: 'LDPE',
        category: 'Films & Wraps',
        unitsPerMonth: 95000,
        gramsPerUnit: 12,
        recycledPct: 20,
      },
      {
        label: 'Replacement PP distribution crate',
        material: 'PP',
        category: 'Crates & Pallets',
        unitsPerMonth: 220,
        gramsPerUnit: 1400,
        recycledPct: 50,
      },
    ],
  },
];

export interface LineItemResult {
  id: string;
  label: string;
  material: PolymerType;
  category: PackagingCategory;
  monthlyKg: number;
  annualKg: number;
  recycledKgPerMonth: number;
  virginKgPerMonth: number;
  annualCo2eKg: number;
  sharePct: number;
}

export interface CalculatorSummary {
  items: LineItemResult[];
  monthlyKg: number;
  annualKg: number;
  annualTonnes: number;
  monthlyVirginKg: number;
  monthlyRecycledKg: number;
  weightedRecycledPct: number;
  annualCo2eTonnes: number;
  annualEprFeeKes: number;
  equivalent500mlBottlesPerMonth: number;
  // What-if reduction simulation outputs
  simAnnualKg: number;
  simAnnualKgSaved: number;
  simVirginKgSaved: number;
  simAnnualCo2eTonnes: number;
  simCo2eAvoidedTonnes: number;
  simFeeSavedKes: number;
  simNewRecycledPct: number;
}

export function calculateFootprint(
  items: CalculatorLineItem[],
  eprRateKesPerKg: number,
  lightweightPct: number,
  extraRecycledPctPts: number,
): CalculatorSummary {
  const safeRate = Math.max(0, Number.isFinite(eprRateKesPerKg) ? eprRateKesPerKg : 0);
  const weightMultiplier = 1 - Math.min(60, Math.max(0, lightweightPct)) / 100;

  let monthlyKg = 0;
  let monthlyRecycledKg = 0;
  let annualCo2eKg = 0;

  let simAnnualKg = 0;
  let simAnnualRecycledKg = 0;
  let simAnnualCo2eKg = 0;

  const partial = items.map((item) => {
    const units = Math.max(0, Number.isFinite(item.unitsPerMonth) ? item.unitsPerMonth : 0);
    const grams = Math.max(0, Number.isFinite(item.gramsPerUnit) ? item.gramsPerUnit : 0);
    const pct = Math.min(100, Math.max(0, Number.isFinite(item.recycledPct) ? item.recycledPct : 0));

    const itemMonthlyKg = (units * grams) / 1000;
    const itemAnnualKg = itemMonthlyKg * 12;
    const itemRecycledMonthly = itemMonthlyKg * (pct / 100);
    const itemVirginMonthly = itemMonthlyKg - itemRecycledMonthly;

    const factor = POLYMER_FACTORS[item.material];
    const blendedFactor =
      factor.virginKgCo2ePerKg * (1 - pct / 100) +
      factor.recycledKgCo2ePerKg * (pct / 100);
    const itemAnnualCo2eKg = itemAnnualKg * blendedFactor;

    monthlyKg += itemMonthlyKg;
    monthlyRecycledKg += itemRecycledMonthly;
    annualCo2eKg += itemAnnualCo2eKg;

    // Simulation: apply lightweighting & PCR boost
    const sAnnualKg = itemAnnualKg * weightMultiplier;
    const sPct = Math.min(100, pct + Math.max(0, extraRecycledPctPts));
    const sRecycledKg = sAnnualKg * (sPct / 100);
    const sBlendedFactor =
      factor.virginKgCo2ePerKg * (1 - sPct / 100) +
      factor.recycledKgCo2ePerKg * (sPct / 100);

    simAnnualKg += sAnnualKg;
    simAnnualRecycledKg += sRecycledKg;
    simAnnualCo2eKg += sAnnualKg * sBlendedFactor;

    return {
      id: item.id,
      label: item.label,
      material: item.material,
      category: item.category,
      monthlyKg: itemMonthlyKg,
      annualKg: itemAnnualKg,
      recycledKgPerMonth: itemRecycledMonthly,
      virginKgPerMonth: itemVirginMonthly,
      annualCo2eKg: itemAnnualCo2eKg,
    };
  });

  const enrichedItems: LineItemResult[] = partial
    .map((p) => ({
      ...p,
      sharePct: monthlyKg > 0 ? Math.round((p.monthlyKg / monthlyKg) * 100) : 0,
    }))
    .sort((a, b) => b.monthlyKg - a.monthlyKg);

  const annualKg = monthlyKg * 12;
  const monthlyVirginKg = monthlyKg - monthlyRecycledKg;
  const weightedRecycledPct = monthlyKg > 0 ? Math.round((monthlyRecycledKg / monthlyKg) * 100) : 0;

  const currentAnnualVirginKg = annualKg - monthlyRecycledKg * 12;
  const simAnnualVirginKg = simAnnualKg - simAnnualRecycledKg;
  const simAnnualKgSaved = Math.max(0, annualKg - simAnnualKg);
  const simVirginKgSaved = Math.max(0, currentAnnualVirginKg - simAnnualVirginKg);
  const simNewRecycledPct =
    simAnnualKg > 0 ? Math.round((simAnnualRecycledKg / simAnnualKg) * 100) : 0;

  // Indicative EPR fee applied to total plastic placed on market (in KES)
  const annualEprFeeKes = annualKg * safeRate;
  const simAnnualEprFeeKes = simAnnualKg * safeRate;
  const simFeeSavedKes = Math.max(0, annualEprFeeKes - simAnnualEprFeeKes);

  return {
    items: enrichedItems,
    monthlyKg,
    annualKg,
    annualTonnes: Number((annualKg / 1000).toFixed(2)),
    monthlyVirginKg,
    monthlyRecycledKg,
    weightedRecycledPct,
    annualCo2eTonnes: Number((annualCo2eKg / 1000).toFixed(1)),
    annualEprFeeKes: Math.round(annualEprFeeKes),
    equivalent500mlBottlesPerMonth: Math.round((monthlyKg * 1000) / 19),
    simAnnualKg,
    simAnnualKgSaved: Math.round(simAnnualKgSaved),
    simVirginKgSaved: Math.round(simVirginKgSaved),
    simAnnualCo2eTonnes: Number((simAnnualCo2eKg / 1000).toFixed(1)),
    simCo2eAvoidedTonnes: Number(((annualCo2eKg - simAnnualCo2eKg) / 1000).toFixed(1)),
    simFeeSavedKes: Math.round(simFeeSavedKes),
    simNewRecycledPct,
  };
}

export function buildEntriesFromCalculator(
  items: CalculatorLineItem[],
  targetMonth: string,
  applySimulation = false,
  lightweightPct = 0,
  extraRecycledPctPts = 0,
): Array<Omit<PlasticEntry, 'id'>> {
  const weightMultiplier = applySimulation
    ? 1 - Math.min(60, Math.max(0, lightweightPct)) / 100
    : 1;

  return items
    .map((item) => {
      const rawKg = (Math.max(0, item.unitsPerMonth) * Math.max(0, item.gramsPerUnit)) / 1000;
      const weightKg = Math.round(rawKg * weightMultiplier);
      const recycledPct = applySimulation
        ? Math.min(100, Math.round(item.recycledPct + Math.max(0, extraRecycledPctPts)))
        : Math.round(item.recycledPct);

      return {
        month: targetMonth,
        material: item.material,
        category: item.category,
        weightKg,
        recycledPct,
        notes: `${item.label} (${item.unitsPerMonth.toLocaleString()} units/mo · ${item.gramsPerUnit}g/unit)${
          applySimulation ? ' [simulated scenario]' : ' [from calculator]'
        }`,
      };
    })
    .filter((entry) => entry.weightKg > 0);
}
