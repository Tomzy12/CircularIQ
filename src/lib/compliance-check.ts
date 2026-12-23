import type { CompanyProfile } from './company';
import type { ComplianceItem, ComplianceStatus, DashboardMetrics } from './circulariq';

export type ReadinessBand = 'Audit Ready' | 'Progressing' | 'Needs Attention' | 'At Risk';

export interface DimensionScore {
  id: 'obligations' | 'recycled' | 'coverage' | 'timeliness';
  label: string;
  scorePct: number;
  detail: string;
  status: 'good' | 'warn' | 'risk';
}

export interface FrameworkBreakdown {
  framework: string;
  total: number;
  met: number;
  partlyMet: number;
  open: number;
  scorePct: number;
}

export interface ComplianceAssessment {
  overallScorePct: number;
  band: ReadinessBand;
  bandTone: 'good' | 'warn' | 'risk';
  bandSummary: string;
  dimensions: DimensionScore[];
  byFramework: FrameworkBreakdown[];
  overdueItems: ComplianceItem[];
  dueSoonItems: ComplianceItem[]; // within 60 days
  monthsWithData: number;
}

export function getReadinessBand(scorePct: number): {
  band: ReadinessBand;
  tone: 'good' | 'warn' | 'risk';
  summary: string;
} {
  if (scorePct >= 85) {
    return {
      band: 'Audit Ready',
      tone: 'good',
      summary: 'Strong evidence coverage, healthy reporting habits, and minimal open exposure.',
    };
  }
  if (scorePct >= 60) {
    return {
      band: 'Progressing',
      tone: 'warn',
      summary: 'Core obligations are underway; close remaining partial or open items before deadlines.',
    };
  }
  if (scorePct >= 35) {
    return {
      band: 'Needs Attention',
      tone: 'warn',
      summary: 'Significant reporting or compliance gaps remain that could affect audits or EPR filings.',
    };
  }
  return {
    band: 'At Risk',
    tone: 'risk',
    summary: 'Urgent gaps detected in obligations, recycled content tracking, or monthly data logs.',
  };
}

export function assessCompliance(
  compliance: ComplianceItem[],
  metrics: DashboardMetrics,
  company: CompanyProfile,
): ComplianceAssessment {
  const todayStr = new Date().toISOString().slice(0, 10);
  const nowMs = Date.now();
  const sixtyDaysMs = 60 * 24 * 60 * 60 * 1000;

  // 1. Obligations checklist score (met = 100, partly_met = 50, open = 0)
  const obligationsPct = metrics.compliancePct;

  // 2. Recycled content target progress
  const recycledPctScore =
    company.targetRecycledPct > 0
      ? Math.min(100, Math.round((metrics.avgRecycledPct / company.targetRecycledPct) * 100))
      : 100;

  // 3. Data coverage (how many of last 12 months have logged entries)
  const monthsWithData = metrics.monthlySeries.filter((m) => m.totalKg > 0).length;
  const coveragePct = Math.round((monthsWithData / 12) * 100);

  // 4. Timeliness (non-met items past due date)
  const overdueItems = compliance.filter(
    (c) => c.status !== 'met' && c.dueDate < todayStr,
  );
  const dueSoonItems = compliance.filter((c) => {
    if (c.status === 'met' || c.dueDate < todayStr) return false;
    const dueMs = Date.parse(c.dueDate);
    return Number.isFinite(dueMs) && dueMs - nowMs <= sixtyDaysMs;
  });

  const timelinessPct =
    compliance.length === 0
      ? 0
      : Math.max(
          0,
          Math.round(((compliance.length - overdueItems.length) / compliance.length) * 100),
        );

  // Weighted composite readiness score
  // 45% Obligations, 25% Data Coverage, 15% Recycled Target Progress, 15% Timeliness
  const overallScorePct = Math.round(
    obligationsPct * 0.45 +
      coveragePct * 0.25 +
      recycledPctScore * 0.15 +
      timelinessPct * 0.15,
  );

  const { band, tone, summary } = getReadinessBand(overallScorePct);

  const toneFor = (pct: number): 'good' | 'warn' | 'risk' =>
    pct >= 80 ? 'good' : pct >= 50 ? 'warn' : 'risk';

  const dimensions: DimensionScore[] = [
    {
      id: 'obligations',
      label: 'EPR checklist obligations',
      scorePct: obligationsPct,
      detail:
        compliance.length === 0
          ? 'No requirements tracked yet'
          : `${metrics.metCount} met · ${metrics.partlyMetCount} partial · ${metrics.openCount} open`,
      status: toneFor(obligationsPct),
    },
    {
      id: 'coverage',
      label: '12-month data coverage',
      scorePct: coveragePct,
      detail: `${monthsWithData} of 12 recent months logged`,
      status: toneFor(coveragePct),
    },
    {
      id: 'recycled',
      label: 'Recycled content target',
      scorePct: recycledPctScore,
      detail: `${metrics.avgRecycledPct}% actual vs ${company.targetRecycledPct}% target`,
      status: toneFor(recycledPctScore),
    },
    {
      id: 'timeliness',
      label: 'Deadline timeliness',
      scorePct: timelinessPct,
      detail:
        overdueItems.length === 0
          ? dueSoonItems.length > 0
            ? `${dueSoonItems.length} due within 60 days`
            : 'No overdue items'
          : `${overdueItems.length} overdue item${overdueItems.length === 1 ? '' : 's'}`,
      status: overdueItems.length === 0 ? (dueSoonItems.length > 0 ? 'warn' : 'good') : 'risk',
    },
  ];

  // Breakdown by framework
  const fwMap = new Map<string, { met: number; partlyMet: number; open: number }>();
  for (const item of compliance) {
    const key = item.framework || 'Other';
    const cur = fwMap.get(key) ?? { met: 0, partlyMet: 0, open: 0 };
    if (item.status === 'met') cur.met++;
    else if (item.status === 'partly_met') cur.partlyMet++;
    else cur.open++;
    fwMap.set(key, cur);
  }

  const byFramework: FrameworkBreakdown[] = Array.from(fwMap.entries())
    .map(([framework, counts]) => {
      const total = counts.met + counts.partlyMet + counts.open;
      const scorePct =
        total > 0 ? Math.round(((counts.met + counts.partlyMet * 0.5) / total) * 100) : 0;
      return { framework, total, ...counts, scorePct };
    })
    .sort((a, b) => a.scorePct - b.scorePct);

  return {
    overallScorePct,
    band,
    bandTone: tone,
    bandSummary: summary,
    dimensions,
    byFramework,
    overdueItems,
    dueSoonItems,
    monthsWithData,
  };
}

export interface SelfCheckQuestion {
  id: string;
  question: string;
  framework: string;
  defaultOwner: string;
  guidance: string;
}

export const EPR_SELF_CHECK_QUESTIONS: SelfCheckQuestion[] = [
  {
    id: 'sc-pro',
    question: 'Registered with a licensed Producer Responsibility Organisation (PRO) or national scheme?',
    framework: 'Kenya NEMA EPR Regulations',
    defaultOwner: 'Compliance Lead',
    guidance: 'Keep your active PRO membership certificate and registration number on file.',
  },
  {
    id: 'sc-mass-balance',
    question: 'Annual plastic packaging volumes reconciled against supplier invoices (mass balance)?',
    framework: 'EPR Reporting',
    defaultOwner: 'Operations Manager',
    guidance: 'Separate primary, secondary, and tertiary packaging weights by polymer type.',
  },
  {
    id: 'sc-labeling',
    question: 'Resin identification codes and recyclability guidance printed on primary packaging?',
    framework: 'KEBS Packaging Standards',
    defaultOwner: 'Packaging Team',
    guidance: 'Verify artwork for PET, HDPE, LDPE, and PP lines carries clear resin symbols.',
  },
  {
    id: 'sc-collector',
    question: 'Signed take-back or collection partnership with verified recyclers or waste-picker groups?',
    framework: 'Circular Recovery Target',
    defaultOwner: 'Sustainability Officer',
    guidance: 'Retain collection weighbridge tickets as proof of recovered tonnage.',
  },
  {
    id: 'sc-pcr-cert',
    question: 'Supplier declarations confirming post-consumer recycled (PCR) resin percentage?',
    framework: 'Material Traceability',
    defaultOwner: 'Procurement Lead',
    guidance: 'Request batch certificates so recycled content claims remain audit-defensible.',
  },
  {
    id: 'sc-single-use',
    question: 'Phase-out plan documented for hard-to-recycle multi-layer sachets and PVC wraps?',
    framework: 'Internal Circularity Policy',
    defaultOwner: 'Packaging Team',
    guidance: 'Prioritise mono-material films or refillable bulk options on top-volume SKUs.',
  },
];

export type SelfCheckAnswer = ComplianceStatus; // 'met' | 'partly_met' | 'open'

export function calculateSelfCheckScore(answers: Record<string, SelfCheckAnswer>): number {
  const values = EPR_SELF_CHECK_QUESTIONS.map((q) => answers[q.id] ?? 'open');
  const sum = values.reduce((acc, v) => acc + (v === 'met' ? 1 : v === 'partly_met' ? 0.5 : 0), 0);
  return Math.round((sum / EPR_SELF_CHECK_QUESTIONS.length) * 100);
}
