import { useCallback, useEffect, useState } from 'react';

export const POLYMERS = [
  'PET',
  'HDPE',
  'LDPE',
  'PP',
  'PS',
  'PVC',
  'Multi-layer',
  'Other',
] as const;

export type PolymerType = (typeof POLYMERS)[number];

export const PACKAGING_CATEGORIES = [
  'Bottles & Jars',
  'Films & Wraps',
  'Rigid Containers',
  'Sachets & Pouches',
  'Crates & Pallets',
  'Other',
] as const;

export type PackagingCategory = (typeof PACKAGING_CATEGORIES)[number];

export type ComplianceStatus = 'met' | 'partly_met' | 'open';

export interface Subsidiary {
  id: string;
  name: string;
  town: string;
  isHeadquarters: boolean;
  monthlyTargetKg: number;
}

export const KENYAN_TOWNS = [
  'Nairobi',
  'Mombasa',
  'Kisumu',
  'Nakuru',
  'Eldoret',
  'Thika',
  'Machakos',
  'Naivasha',
  'Nyeri',
  'Malindi',
  'Meru',
  'Kakamega',
] as const;

export const DEFAULT_SEED_SUBSIDIARIES: Subsidiary[] = [
  {
    id: 'sub-nairobi',
    name: 'Nairobi HQ',
    town: 'Nairobi',
    isHeadquarters: true,
    monthlyTargetKg: 9000,
  },
  {
    id: 'sub-mombasa',
    name: 'Mombasa Coast Plant',
    town: 'Mombasa',
    isHeadquarters: false,
    monthlyTargetKg: 5500,
  },
  {
    id: 'sub-kisumu',
    name: 'Kisumu Lake Depot',
    town: 'Kisumu',
    isHeadquarters: false,
    monthlyTargetKg: 3500,
  },
  {
    id: 'sub-nakuru',
    name: 'Nakuru Valley Hub',
    town: 'Nakuru',
    isHeadquarters: false,
    monthlyTargetKg: 2500,
  },
];

export interface PlasticEntry {
  id: string;
  month: string; // YYYY-MM
  material: PolymerType;
  category: PackagingCategory;
  weightKg: number;
  recycledPct: number; // 0 - 100
  notes?: string;
  subsidiaryId?: string;
  submittedBy?: string;
}

export interface ComplianceItem {
  id: string;
  title: string;
  framework: string;
  status: ComplianceStatus;
  owner: string;
  dueDate: string;
  notes?: string;
}

export interface Recommendation {
  id: string;
  title: string;
  priority: 'high' | 'medium' | 'low';
  estimatedSavingsKg: number;
  category: string;
  rationale: string;
  actionStep: string;
}

const STORAGE_KEY = 'circulariq_workspace_v1';

export function getRecentMonths(count = 12): string[] {
  const months: string[] = [];
  const now = new Date();
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    months.push(`${yyyy}-${mm}`);
  }
  return months;
}

export function formatMonthShort(yyyyMm: string): string {
  const parts = yyyyMm.split('-');
  if (parts.length !== 2) return yyyyMm;
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, 1);
  return date.toLocaleDateString('en-US', { month: 'short' });
}

export function formatMonthFull(yyyyMm: string): string {
  const parts = yyyyMm.split('-');
  if (parts.length !== 2) return yyyyMm;
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, 1);
  return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

export function createSeedEntries(subsidiaries?: Subsidiary[]): PlasticEntry[] {
  const subs = subsidiaries && subsidiaries.length > 0 ? subsidiaries : DEFAULT_SEED_SUBSIDIARIES;
  const pickSubId = (preferredIndex: number): string => subs[preferredIndex % subs.length].id;

  const months = getRecentMonths(12);
  const template: Array<Omit<PlasticEntry, 'id' | 'month' | 'subsidiaryId'> & { subIdx: number }> = [
    {
      material: 'PET',
      category: 'Bottles & Jars',
      weightKg: 5800,
      recycledPct: 32,
      notes: 'Beverage 500ml & 1L lines',
      subIdx: 0,
    },
    {
      material: 'PET',
      category: 'Bottles & Jars',
      weightKg: 3400,
      recycledPct: 26,
      notes: 'Coastal bottling line',
      subIdx: 1,
    },
    {
      material: 'LDPE',
      category: 'Films & Wraps',
      weightKg: 3200,
      recycledPct: 14,
      notes: 'Secondary pallet shrink wrap',
      subIdx: 2,
    },
    {
      material: 'HDPE',
      category: 'Rigid Containers',
      weightKg: 2600,
      recycledPct: 35,
      notes: 'Bulk dairy & detergent tubs',
      subIdx: 3,
    },
    {
      material: 'Multi-layer',
      category: 'Sachets & Pouches',
      weightKg: 2200,
      recycledPct: 0,
      notes: 'Single-serve retail packs',
      subIdx: 1,
    },
    {
      material: 'PP',
      category: 'Crates & Pallets',
      weightKg: 1900,
      recycledPct: 50,
      notes: 'Returnable distribution crates',
      subIdx: 0,
    },
  ];

  const entries: PlasticEntry[] = [];
  months.forEach((month, idx) => {
    // Gradual downward improvement with a seasonal spike near month 9
    const seasonalFactor = idx === 9 ? 1.16 : Math.max(0.76, 1.08 - idx * 0.025);
    const recycledImprovement = Math.min(12, Math.floor(idx / 2) * 2);
    template.forEach(({ subIdx, ...t }, tIdx) => {
      entries.push({
        ...t,
        id: `seed-${month}-${tIdx}`,
        month,
        subsidiaryId: pickSubId(subIdx),
        weightKg: Math.round(t.weightKg * seasonalFactor),
        recycledPct:
          t.material === 'Multi-layer'
            ? 0
            : Math.min(75, t.recycledPct + recycledImprovement),
      });
    });
  });

  return entries;
}

export const SEED_COMPLIANCE: ComplianceItem[] = [
  {
    id: 'comp-1',
    title: 'Extended Producer Responsibility (EPR) Registration',
    framework: 'Kenya NEMA EPR Regulations',
    status: 'met',
    owner: 'Compliance Lead',
    dueDate: '2026-03-31',
    notes: 'Registered with Producer Responsibility Organisation; certificate on file.',
  },
  {
    id: 'comp-2',
    title: 'Annual Packaging & Plastic Mass Balance Return',
    framework: 'EPR Reporting',
    status: 'partly_met',
    owner: 'Operations Manager',
    dueDate: '2027-01-31',
    notes: 'Q1–Q3 volumes reconciled; awaiting final supplier invoices for Q4.',
  },
  {
    id: 'comp-3',
    title: 'Recycled Content & Resin Identification Labeling',
    framework: 'KEBS Packaging Standards',
    status: 'partly_met',
    owner: 'Packaging Team',
    dueDate: '2027-03-15',
    notes: 'PET beverage artwork updated; LDPE film plates pending revision.',
  },
  {
    id: 'comp-4',
    title: 'Take-Back & Collector Cooperative Partnership',
    framework: 'Circular Recovery Target',
    status: 'open',
    owner: 'Sustainability Officer',
    dueDate: '2027-06-30',
    notes: 'Shortlisting regional waste-picker cooperatives and mechanical recyclers.',
  },
];

export interface MonthlyDatum {
  month: string;
  label: string;
  fullLabel: string;
  totalKg: number;
  recycledKg: number;
  virginKg: number;
  isSpike: boolean;
}

export interface DashboardMetrics {
  totalKg: number;
  totalTonnes: number;
  virginKg: number;
  recycledKg: number;
  avgRecycledPct: number;
  compliancePct: number;
  metCount: number;
  partlyMetCount: number;
  openCount: number;
  momDeltaPct: number | null;
  yoyDeltaPct: number | null;
  monthlySeries: MonthlyDatum[];
  byPolymer: Array<{ material: PolymerType; weightKg: number; sharePct: number }>;
  byCategory: Array<{ category: PackagingCategory; weightKg: number; sharePct: number }>;
  spikeMonth: MonthlyDatum | null;
}

export function calculateMetrics(
  entries: PlasticEntry[],
  compliance: ComplianceItem[],
): DashboardMetrics {
  const totalKg = entries.reduce((sum, e) => sum + e.weightKg, 0);
  const recycledKg = entries.reduce((sum, e) => sum + e.weightKg * (e.recycledPct / 100), 0);
  const virginKg = totalKg - recycledKg;
  const avgRecycledPct = totalKg > 0 ? Math.round((recycledKg / totalKg) * 100) : 0;

  const metCount = compliance.filter((c) => c.status === 'met').length;
  const partlyMetCount = compliance.filter((c) => c.status === 'partly_met').length;
  const openCount = compliance.filter((c) => c.status === 'open').length;
  const compliancePct =
    compliance.length > 0
      ? Math.round(((metCount + partlyMetCount * 0.5) / compliance.length) * 100)
      : 0;

  const monthBuckets = new Map<string, { totalKg: number; recycledKg: number }>();
  for (const m of getRecentMonths(12)) {
    monthBuckets.set(m, { totalKg: 0, recycledKg: 0 });
  }
  for (const e of entries) {
    const existing = monthBuckets.get(e.month) ?? { totalKg: 0, recycledKg: 0 };
    existing.totalKg += e.weightKg;
    existing.recycledKg += e.weightKg * (e.recycledPct / 100);
    monthBuckets.set(e.month, existing);
  }

  const rawSeries = Array.from(monthBuckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([month, vals]) => ({
      month,
      label: formatMonthShort(month),
      fullLabel: formatMonthFull(month),
      totalKg: Math.round(vals.totalKg),
      recycledKg: Math.round(vals.recycledKg),
      virginKg: Math.round(vals.totalKg - vals.recycledKg),
    }));

  const nonZeroTotals = rawSeries.map((r) => r.totalKg).filter((v) => v > 0);
  const meanMonthly =
    nonZeroTotals.length > 0
      ? nonZeroTotals.reduce((a, b) => a + b, 0) / nonZeroTotals.length
      : 0;

  const monthlySeries: MonthlyDatum[] = rawSeries.map((r) => ({
    ...r,
    isSpike: meanMonthly > 0 && r.totalKg > meanMonthly * 1.15,
  }));

  const spikeMonth =
    monthlySeries
      .filter((m) => m.isSpike)
      .sort((a, b) => b.totalKg - a.totalKg)[0] ?? null;

  let momDeltaPct: number | null = null;
  if (monthlySeries.length >= 2) {
    const prev = monthlySeries[monthlySeries.length - 2].totalKg;
    const curr = monthlySeries[monthlySeries.length - 1].totalKg;
    if (prev > 0) {
      momDeltaPct = Math.round(((curr - prev) / prev) * 100);
    }
  }

  let yoyDeltaPct: number | null = null;
  if (monthlySeries.length >= 2) {
    const first = monthlySeries[0].totalKg;
    const last = monthlySeries[monthlySeries.length - 1].totalKg;
    if (first > 0) {
      yoyDeltaPct = Math.round(((last - first) / first) * 100);
    }
  }

  const polymerTotals = new Map<PolymerType, number>();
  const categoryTotals = new Map<PackagingCategory, number>();

  for (const e of entries) {
    polymerTotals.set(e.material, (polymerTotals.get(e.material) ?? 0) + e.weightKg);
    categoryTotals.set(e.category, (categoryTotals.get(e.category) ?? 0) + e.weightKg);
  }

  const byPolymer = Array.from(polymerTotals.entries())
    .map(([material, weightKg]) => ({
      material,
      weightKg: Math.round(weightKg),
      sharePct: totalKg > 0 ? Math.round((weightKg / totalKg) * 100) : 0,
    }))
    .sort((a, b) => b.weightKg - a.weightKg);

  const byCategory = Array.from(categoryTotals.entries())
    .map(([category, weightKg]) => ({
      category,
      weightKg: Math.round(weightKg),
      sharePct: totalKg > 0 ? Math.round((weightKg / totalKg) * 100) : 0,
    }))
    .sort((a, b) => b.weightKg - a.weightKg);

  return {
    totalKg: Math.round(totalKg),
    totalTonnes: Number((totalKg / 1000).toFixed(1)),
    virginKg: Math.round(virginKg),
    recycledKg: Math.round(recycledKg),
    avgRecycledPct,
    compliancePct,
    metCount,
    partlyMetCount,
    openCount,
    momDeltaPct,
    yoyDeltaPct,
    monthlySeries,
    byPolymer,
    byCategory,
    spikeMonth,
  };
}

export function generateRecommendations(
  entries: PlasticEntry[],
  compliance: ComplianceItem[],
  metrics: DashboardMetrics,
): Recommendation[] {
  const recs: Recommendation[] = [];

  const multiLayerKg = entries
    .filter((e) => e.material === 'Multi-layer' || e.category === 'Sachets & Pouches')
    .reduce((sum, e) => sum + e.weightKg, 0);

  if (multiLayerKg > 0) {
    const share = metrics.totalKg > 0 ? Math.round((multiLayerKg / metrics.totalKg) * 100) : 0;
    recs.push({
      id: 'rec-multilayer',
      title: 'Transition multi-layer sachets to mono-material films',
      priority: share >= 10 ? 'high' : 'medium',
      estimatedSavingsKg: Math.round(multiLayerKg * 0.35),
      category: 'Packaging redesign',
      rationale: `Multi-layer and sachet packaging accounts for ${multiLayerKg.toLocaleString()} kg (${share}% of your total footprint) with limited local recyclability.`,
      actionStep: 'Pilot mono-PE pouches or refillable bulk dispensers on your highest-volume SKUs.',
    });
  }

  if (metrics.avgRecycledPct < 35 && metrics.totalKg > 0) {
    const gapPct = 35 - metrics.avgRecycledPct;
    recs.push({
      id: 'rec-rpet',
      title: 'Lift post-consumer recycled (PCR) resin share to 35%',
      priority: metrics.avgRecycledPct < 25 ? 'high' : 'medium',
      estimatedSavingsKg: Math.round(metrics.totalKg * (gapPct / 100)),
      category: 'Material sourcing',
      rationale: `Your portfolio averages ${metrics.avgRecycledPct}% recycled content, leaving ${metrics.virginKg.toLocaleString()} kg of virgin plastic exposed to rising EPR fees.`,
      actionStep: 'Request food-grade rPET and rHDPE quotes from regional mechanical recyclers.',
    });
  }

  const ldpeFilmsKg = entries
    .filter((e) => e.material === 'LDPE' || e.category === 'Films & Wraps')
    .reduce((sum, e) => sum + e.weightKg, 0);

  if (ldpeFilmsKg > 0) {
    recs.push({
      id: 'rec-stretch-film',
      title: 'Down-gauge secondary shrink and stretch wraps by 15%',
      priority: 'medium',
      estimatedSavingsKg: Math.round(ldpeFilmsKg * 0.15),
      category: 'Logistics & distribution',
      rationale: `Films and wraps represent ${ldpeFilmsKg.toLocaleString()} kg. High-tensile thinner-gauge film lowers plastic mass without losing pallet stability.`,
      actionStep: 'Run a two-week warehouse drop-test using 17-micron high-performance stretch film.',
    });
  }

  const openItems = compliance.filter((c) => c.status === 'open');
  if (openItems.length > 0) {
    recs.push({
      id: 'rec-compliance',
      title: `Close ${openItems.length} open compliance obligation${openItems.length > 1 ? 's' : ''}`,
      priority: 'high',
      estimatedSavingsKg: 0,
      category: 'Regulatory readiness',
      rationale: `"${openItems[0].title}" is currently open and carries upcoming audit or EPR fee exposure.`,
      actionStep: `Confirm owner (${openItems[0].owner}) and file supporting evidence before ${openItems[0].dueDate}.`,
    });
  }

  if (metrics.spikeMonth) {
    recs.push({
      id: 'rec-spike',
      title: `Audit the ${metrics.spikeMonth.fullLabel} volume spike (${(metrics.spikeMonth.totalKg / 1000).toFixed(1)} t)`,
      priority: 'medium',
      estimatedSavingsKg: Math.round(metrics.spikeMonth.totalKg * 0.12),
      category: 'Operations audit',
      rationale: `${metrics.spikeMonth.fullLabel} exceeded your 12-month monthly average by more than 15%.`,
      actionStep: 'Verify supplier batch invoices and check for one-off single-use packaging substitutions.',
    });
  }

  return recs;
}

export interface SubsidiarySummary {
  subsidiary: Subsidiary;
  isUnassigned: boolean;
  totalKg: number;
  virginKg: number;
  recycledKg: number;
  avgRecycledPct: number;
  sharePct: number;
  latestMonthKg: number;
  estimatedEprFee: number;
  entryCount: number;
  isOverTarget: boolean;
}

export function getSubsidiaryById(
  subsidiaryId: string | undefined,
  subsidiaries: Subsidiary[],
): Subsidiary | undefined {
  if (!subsidiaryId) return undefined;
  return subsidiaries.find((s) => s.id === subsidiaryId);
}

export function getSubsidiaryLabel(
  subsidiaryId: string | undefined,
  subsidiaries: Subsidiary[],
): string {
  const match = getSubsidiaryById(subsidiaryId, subsidiaries);
  return match ? `${match.name} (${match.town})` : 'Unassigned / HQ';
}

export function calculateSubsidiaryBreakdown(
  entries: PlasticEntry[],
  subsidiaries: Subsidiary[],
  eprRatePerKg: number,
): SubsidiarySummary[] {
  const grandTotalKg = entries.reduce((sum, e) => sum + e.weightKg, 0);
  const latestMonth =
    entries.length > 0
      ? entries.reduce((max, e) => (e.month > max ? e.month : max), entries[0].month)
      : '';

  const subIds = new Set(subsidiaries.map((s) => s.id));

  const computeRow = (
    subsidiary: Subsidiary,
    subEntries: PlasticEntry[],
    isUnassigned: boolean,
  ): SubsidiarySummary => {
    const totalKg = subEntries.reduce((sum, e) => sum + e.weightKg, 0);
    const recycledKg = subEntries.reduce(
      (sum, e) => sum + e.weightKg * (e.recycledPct / 100),
      0,
    );
    const virginKg = totalKg - recycledKg;
    const avgRecycledPct = totalKg > 0 ? Math.round((recycledKg / totalKg) * 100) : 0;
    const sharePct = grandTotalKg > 0 ? Math.round((totalKg / grandTotalKg) * 100) : 0;
    const latestMonthKg = latestMonth
      ? subEntries
          .filter((e) => e.month === latestMonth)
          .reduce((sum, e) => sum + e.weightKg, 0)
      : 0;
    const estimatedEprFee = Math.round(totalKg * eprRatePerKg);
    const isOverTarget =
      subsidiary.monthlyTargetKg > 0 && latestMonthKg > subsidiary.monthlyTargetKg;

    return {
      subsidiary,
      isUnassigned,
      totalKg: Math.round(totalKg),
      virginKg: Math.round(virginKg),
      recycledKg: Math.round(recycledKg),
      avgRecycledPct,
      sharePct,
      latestMonthKg: Math.round(latestMonthKg),
      estimatedEprFee,
      entryCount: subEntries.length,
      isOverTarget,
    };
  };

  const rows = subsidiaries.map((sub) =>
    computeRow(
      sub,
      entries.filter((e) => e.subsidiaryId === sub.id),
      false,
    ),
  );

  const unassignedEntries = entries.filter(
    (e) => !e.subsidiaryId || !subIds.has(e.subsidiaryId),
  );
  if (unassignedEntries.length > 0) {
    rows.push(
      computeRow(
        {
          id: '__unassigned__',
          name: 'Unassigned / Head Office',
          town: '—',
          isHeadquarters: false,
          monthlyTargetKg: 0,
        },
        unassignedEntries,
        true,
      ),
    );
  }

  return rows.sort((a, b) => {
    if (b.totalKg !== a.totalKg) return b.totalKg - a.totalKg;
    if (a.subsidiary.isHeadquarters !== b.subsidiary.isHeadquarters) {
      return a.subsidiary.isHeadquarters ? -1 : 1;
    }
    return a.subsidiary.name.localeCompare(b.subsidiary.name);
  });
}

export interface CsvParseResult {
  validEntries: Array<Omit<PlasticEntry, 'id'>>;
  errors: string[];
  warnings: string[];
}

export const CSV_TEMPLATE = `month,subsidiary,material,category,weightKg,recycledPct,notes
2026-11,Nairobi HQ,PET,Bottles & Jars,4500,32,500ml beverage bottles
2026-11,Mombasa,LDPE,Films & Wraps,1800,14,Pallet shrink wrap
2026-11,Kisumu,Multi-layer,Sachets & Pouches,950,0,Retail condiment pouches`;

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function resolveSubsidiaryFromCsv(
  raw: string,
  subsidiaries: Subsidiary[],
): Subsidiary | undefined {
  const needle = raw.trim().toLowerCase();
  if (!needle) return undefined;
  return (
    subsidiaries.find((s) => s.id.toLowerCase() === needle) ??
    subsidiaries.find((s) => s.name.toLowerCase() === needle) ??
    subsidiaries.find((s) => s.town.toLowerCase() === needle) ??
    subsidiaries.find((s) => s.name.toLowerCase().includes(needle))
  );
}

export function parsePlasticCsv(
  csvText: string,
  options?: { subsidiaries?: Subsidiary[]; defaultSubsidiaryId?: string },
): CsvParseResult {
  const subsidiaries = options?.subsidiaries ?? [];
  const defaultSubsidiaryId = options?.defaultSubsidiaryId;

  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return {
      validEntries: [],
      errors: ['CSV must include a header row and at least one data row.'],
      warnings: [],
    };
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const subColIdx = ['subsidiary', 'branch', 'town', 'location', 'site']
    .map((alias) => headers.indexOf(alias))
    .find((i) => i !== -1) ?? -1;

  const idx = {
    month: headers.indexOf('month'),
    material: headers.indexOf('material'),
    category: headers.indexOf('category'),
    weightKg: headers.indexOf('weightkg'),
    recycledPct: headers.indexOf('recycledpct'),
    notes: headers.indexOf('notes'),
    subsidiary: subColIdx,
  };

  if (idx.month === -1 || idx.material === -1 || idx.weightKg === -1) {
    return {
      validEntries: [],
      errors: ['Missing required headers. Expected at least: month, material, weightKg.'],
      warnings: [],
    };
  }

  const validEntries: Array<Omit<PlasticEntry, 'id'>> = [];
  const errors: string[] = [];
  const warnings: string[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const rowNum = i + 1;

    const month = cols[idx.month] ?? '';
    if (!/^\d{4}-\d{2}$/.test(month)) {
      errors.push(`Row ${rowNum}: Invalid month "${month}" (expected YYYY-MM).`);
      continue;
    }

    const rawMaterial = cols[idx.material] ?? '';
    const matchedMaterial =
      POLYMERS.find((p) => p.toLowerCase() === rawMaterial.toLowerCase()) ?? 'Other';

    const rawCategory = idx.category !== -1 ? (cols[idx.category] ?? '') : 'Other';
    const matchedCategory =
      PACKAGING_CATEGORIES.find((c) => c.toLowerCase() === rawCategory.toLowerCase()) ?? 'Other';

    const weightKg = Number(cols[idx.weightKg]);
    if (!Number.isFinite(weightKg) || weightKg <= 0) {
      errors.push(`Row ${rowNum}: weightKg must be a positive number.`);
      continue;
    }

    const recycledRaw = idx.recycledPct !== -1 ? Number(cols[idx.recycledPct] || 0) : 0;
    const recycledPct = Number.isFinite(recycledRaw)
      ? Math.min(100, Math.max(0, recycledRaw))
      : 0;

    const notes = idx.notes !== -1 && cols[idx.notes] ? cols[idx.notes] : undefined;

    let subsidiaryId = defaultSubsidiaryId;
    if (idx.subsidiary !== -1 && cols[idx.subsidiary]) {
      const matchedSub = resolveSubsidiaryFromCsv(cols[idx.subsidiary], subsidiaries);
      if (matchedSub) {
        subsidiaryId = matchedSub.id;
      } else if (subsidiaries.length > 0) {
        warnings.push(
          `Row ${rowNum}: Branch "${cols[idx.subsidiary]}" not found — assigned to default branch.`,
        );
      }
    }

    validEntries.push({
      month,
      material: matchedMaterial,
      category: matchedCategory,
      weightKg,
      recycledPct,
      notes,
      subsidiaryId,
    });
  }

  return { validEntries, errors, warnings };
}

export function exportAuditCsv(
  entries: PlasticEntry[],
  subsidiaries: Subsidiary[] = [],
): string {
  const header = 'id,month,subsidiary,town,material,category,weightKg,recycledPct,virginKg,recycledKg,submittedBy,notes';
  const rows = entries.map((e) => {
    const sub = getSubsidiaryById(e.subsidiaryId, subsidiaries);
    const subName = (sub?.name ?? 'Unassigned / HQ').replace(/"/g, '""');
    const subTown = (sub?.town ?? '').replace(/"/g, '""');
    const recycledKg = Math.round(e.weightKg * (e.recycledPct / 100));
    const virginKg = e.weightKg - recycledKg;
    const safeSubmittedBy = (e.submittedBy ?? '').replace(/"/g, '""');
    const safeNotes = (e.notes ?? '').replace(/"/g, '""');
    return `${e.id},${e.month},"${subName}","${subTown}",${e.material},"${e.category}",${e.weightKg},${e.recycledPct},${virginKg},${recycledKg},"${safeSubmittedBy}","${safeNotes}"`;
  });
  return [header, ...rows].join('\n');
}

interface StoredWorkspace {
  entries: PlasticEntry[];
  compliance: ComplianceItem[];
}

export function useCircularIQStore() {
  const [workspace, setWorkspace] = useState<StoredWorkspace>(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as StoredWorkspace;
          if (Array.isArray(parsed.entries) && Array.isArray(parsed.compliance)) {
            return parsed;
          }
        }
      } catch {
        // Fallback to seed data
      }
    }
    return { entries: createSeedEntries(), compliance: SEED_COMPLIANCE };
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
    } catch {
      // Ignore quota errors
    }
  }, [workspace]);

  const addEntry = useCallback((entry: Omit<PlasticEntry, 'id'>) => {
    const newEntry: PlasticEntry = {
      ...entry,
      id: `entry-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    };
    setWorkspace((prev) => ({
      ...prev,
      entries: [newEntry, ...prev.entries],
    }));
  }, []);

  const updateEntry = useCallback((id: string, patch: Partial<Omit<PlasticEntry, 'id'>>) => {
    setWorkspace((prev) => ({
      ...prev,
      entries: prev.entries.map((e) => (e.id === id ? { ...e, ...patch } : e)),
    }));
  }, []);

  const addBulkEntries = useCallback((entries: Array<Omit<PlasticEntry, 'id'>>) => {
    const stamped = entries.map((entry, i) => ({
      ...entry,
      id: `csv-${Date.now()}-${i}`,
    }));
    setWorkspace((prev) => ({
      ...prev,
      entries: [...stamped, ...prev.entries],
    }));
  }, []);

  const deleteEntry = useCallback((id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      entries: prev.entries.filter((e) => e.id !== id),
    }));
  }, []);

  const updateComplianceStatus = useCallback((id: string, status: ComplianceStatus) => {
    setWorkspace((prev) => ({
      ...prev,
      compliance: prev.compliance.map((c) => (c.id === id ? { ...c, status } : c)),
    }));
  }, []);

  const addComplianceItem = useCallback((item: Omit<ComplianceItem, 'id'>) => {
    const newItem: ComplianceItem = {
      ...item,
      id: `comp-${Date.now()}`,
    };
    setWorkspace((prev) => ({
      ...prev,
      compliance: [...prev.compliance, newItem],
    }));
  }, []);

  const deleteComplianceItem = useCallback((id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      compliance: prev.compliance.filter((c) => c.id !== id),
    }));
  }, []);

  const resetDemoData = useCallback(() => {
    setWorkspace({
      entries: createSeedEntries(),
      compliance: SEED_COMPLIANCE,
    });
  }, []);

  const metrics = calculateMetrics(workspace.entries, workspace.compliance);
  const recommendations = generateRecommendations(
    workspace.entries,
    workspace.compliance,
    metrics,
  );

  return {
    entries: workspace.entries,
    compliance: workspace.compliance,
    metrics,
    recommendations,
    addEntry,
    updateEntry,
    addBulkEntries,
    deleteEntry,
    updateComplianceStatus,
    addComplianceItem,
    deleteComplianceItem,
    resetDemoData,
  };
}
